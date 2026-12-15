import asyncio
from contextlib import asynccontextmanager, suppress
from datetime import date
import logging
import json
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException, Path as PathParam, Query
from fastapi.exceptions import RequestValidationError
from fastapi.requests import Request
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
import pymysql
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .capture_routes import create_capture_router
from .capture_store import CaptureStore
from .database import Database, korean_day
from .live_camera import detection_events, preview_events, preview_stream
from .mission_area import CAPTURE_TEST_MISSION, TARGET_AREA, target_in_area
from .mission_routes import create_mission_router
from .mission_storage import MissionStore
from .runtime_paths import runtime_root
from .schemas import Target
from .simulator import ControlError, Simulator
from .status_updates import StatusUpdates
from .storage import RunStore
from .training_routes import TrainingService, create_training_router

ASSETS = Path(__file__).resolve().with_name("web")
LOG = logging.getLogger(__name__)


class ConsoleFiles(StaticFiles):
    async def get_response(self, path, scope):
        response = await super().get_response(path, scope)
        if path.endswith((".js", ".css")):
            response.headers["Cache-Control"] = "no-cache"
        return response


def same_origin_control(x_maritime_control: Annotated[str | None, Header()] = None):
    if x_maritime_control != "1":
        raise HTTPException(403, "시뮬레이션 UI에서 요청해 주세요.")


def create_app(simulator=None, *, capture_directory=None):
    database = Database()
    spool = Path(capture_directory or runtime_root() / "captures")
    runs = RunStore(database)
    captures = CaptureStore(database, spool, runs=runs)
    training = TrainingService()
    sim = simulator or Simulator(runs, capture_directory=spool, capture_enabled=captures.is_enabled,
                                 capture_weights=training.current_weights)

    def read_status():
        return {**sim.snapshot(), "target_area": TARGET_AREA, "capture_test_mission": CAPTURE_TEST_MISSION,
                "capture_enabled": captures.is_enabled()}

    status_updates = StatusUpdates(read_status)

    @asynccontextmanager
    async def lifespan(_app):
        closing = asyncio.Event()

        async def sync_captures():
            reported = False
            while True:
                try:
                    await asyncio.to_thread(captures.sync)
                    reported = False
                except (OSError, pymysql.MySQLError):
                    if not reported:
                        LOG.warning("Could not sync patrol captures to MySQL. Will retry.", exc_info=True)
                        reported = True
                if closing.is_set():
                    break
                try:
                    await asyncio.wait_for(closing.wait(), timeout=2)
                except asyncio.TimeoutError:
                    pass

        sync_task = asyncio.create_task(sync_captures())
        status_task = asyncio.create_task(status_updates.watch())
        try:
            yield
        finally:
            status_task.cancel()
            with suppress(asyncio.CancelledError):
                await status_task
            await asyncio.to_thread(sim.close)
            closing.set()
            await sync_task

    api = FastAPI(title="Maritime Simulator Console", lifespan=lifespan)
    api.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"])
    api.mount("/static", ConsoleFiles(directory=ASSETS), name="static")
    api.include_router(create_mission_router(MissionStore(database), same_origin_control))
    api.include_router(create_training_router(same_origin_control, training, captures=captures))
    api.include_router(create_capture_router(captures, same_origin_control, training_store=training.store))

    @api.exception_handler(ControlError)
    def control_failed(_request: Request, exc: ControlError):
        return JSONResponse({"detail": str(exc)}, status_code=409)

    @api.exception_handler(pymysql.MySQLError)
    def database_failed(_request: Request, _exc: pymysql.MySQLError):
        return JSONResponse({"detail": "로컬 MySQL 연결을 확인해 주세요."}, status_code=503)

    @api.exception_handler(RequestValidationError)
    def invalid_request(request: Request, exc: RequestValidationError):
        detail = "좌표를 숫자로 입력하고 고도는 0.1m보다 크게 입력해 주세요."
        if request.method == "GET" and request.url.path == "/api/runs":
            detail = "실행 이력 검색 날짜와 실행 번호를 확인해 주세요."
        elif request.url.path.startswith("/api/training"):
            detail = "학습 요청값을 확인해 주세요. 라벨 박스는 이미지 안에, 학습 반복은 1~100으로 입력해 주세요."
        elif request.url.path.startswith("/api/captures"):
            detail = ("영상 이름은 줄바꿈 없이 80자 이하로 입력해 주세요."
                      if request.url.path.endswith("/video-name") and any(
                          "video_name" in error["loc"] for error in exc.errors())
                      else "촬영 요청값을 확인해 주세요.")
        elif request.url.path.startswith("/api/missions"):
            fields = {error["loc"][-1] for error in exc.errors()}
            if "name" in fields:
                detail = "임무 이름을 1~80자로 입력해 주세요."
            elif not fields.intersection({"north", "east", "altitude"}):
                detail = "임무 설정 요청값을 확인해 주세요."
        return JSONResponse({"detail": detail}, status_code=422)

    @api.get("/", include_in_schema=False)
    def index():
        return FileResponse(ASSETS / "index.html", headers={"Cache-Control": "no-cache"})

    @api.get("/training", include_in_schema=False)
    def training():
        return RedirectResponse("/#training")

    @api.get("/api/status")
    async def state():
        async def refresh_capture_settings():
            with suppress(pymysql.MySQLError):
                await asyncio.to_thread(captures.refresh_enabled)

        await asyncio.gather(asyncio.to_thread(sim.refresh_history), refresh_capture_settings())
        return await status_updates.refresh()

    @api.get("/api/status/events")
    async def status_events():
        return StreamingResponse(status_updates.events(), media_type="text/event-stream",
                                 headers={"Cache-Control": "no-store"})

    @api.get("/api/runs")
    def run_history(
        offset: Annotated[int, Query(ge=0, le=2**32 - 1)] = 0,
        limit: Annotated[int, Query(ge=1, le=50)] = 10,
        run_id: Annotated[int | None, Query(gt=0, le=2**64 - 1)] = None,
        phase: Annotated[str | None, Query(min_length=1, max_length=24)] = None,
        day: Annotated[date | None, Query(ge=date(1001, 1, 1))] = None,
    ):
        return runs.list(offset, limit, run_id=run_id, phase=phase, dates=korean_day(day) if day else None)

    @api.get("/api/runs/{run_id}")
    def run_detail(run_id: Annotated[int, PathParam(gt=0, le=2**64 - 1)]):
        detail = runs.detail(run_id)
        if detail is None:
            raise HTTPException(404, "실행 기록을 찾을 수 없습니다.")
        detail["capture_events"] = captures.run_events(run_id)
        return detail

    @api.post("/api/runs", status_code=202, dependencies=[Depends(same_origin_control)])
    async def start(target: Target):
        if not target_in_area(target.north, target.east):
            raise HTTPException(422, "목표점을 지도에 표시된 임무 설정 범위 안에 지정해 주세요.")
        await asyncio.to_thread(captures.refresh_enabled)
        run = await asyncio.to_thread(sim.start, target.model_dump())
        return {**run, "status": await status_updates.refresh()}

    @api.get("/api/runs/{run_id}/camera")
    def live_camera(run_id: Annotated[int, PathParam(gt=0, le=2**64 - 1)]):
        return StreamingResponse(
            preview_events(sim, run_id), media_type="text/event-stream",
            headers={"Cache-Control": "no-store"},
        )

    @api.get("/api/runs/{run_id}/camera/stream")
    def live_camera_binary(run_id: Annotated[int, PathParam(gt=0, le=2**64 - 1)]):
        return StreamingResponse(
            preview_stream(sim, run_id), media_type="application/octet-stream", headers={"Cache-Control": "no-store"},
        )

    @api.get("/api/runs/{run_id}/camera/detections")
    def live_camera_detections(run_id: Annotated[int, PathParam(gt=0, le=2**64 - 1)]):
        return StreamingResponse(
            detection_events(sim, run_id), media_type="text/event-stream",
            headers={"Cache-Control": "no-store"},
        )

    @api.get("/api/runs/{run_id}/position")
    def live_position(run_id: Annotated[int, PathParam(gt=0, le=2**64 - 1)]):
        async def updates():
            previous = None
            yield b": position\n\n"
            while True:
                active, position = sim.map_position(run_id)
                if not active:
                    yield b"event: ended\ndata: ended\n\n"
                    return
                if position and position["sample"] != previous:
                    previous = position["sample"]
                    yield f"data: {json.dumps(position, separators=(',', ':'))}\n\n".encode("ascii")
                await asyncio.sleep(0.035)

        return StreamingResponse(updates(), media_type="text/event-stream", headers={"Cache-Control": "no-store"})

    @api.post("/api/runs/{run_id}/return", status_code=202, dependencies=[Depends(same_origin_control)])
    async def return_to_launch(run_id: int):
        await asyncio.to_thread(sim.return_to_launch, run_id)
        return {"accepted": True, "status": await status_updates.refresh()}

    @api.post("/api/runs/{run_id}/stop", status_code=202, dependencies=[Depends(same_origin_control)])
    async def stop(run_id: int):
        await asyncio.to_thread(sim.stop, run_id)
        return {"accepted": True, "status": await status_updates.refresh()}

    return api


app = create_app()
