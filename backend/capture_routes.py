from datetime import date
import re
import sqlite3
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, StrictBool, StringConstraints

from .capture_store import CapturePending, PHOTO, VIDEO
from .database import korean_day


class CollectionUpdate(BaseModel):
    enabled: StrictBool


class VideoNameUpdate(BaseModel):
    video_name: Annotated[str, StringConstraints(strip_whitespace=True, max_length=80,
                                               pattern=r"^[^\x00-\x1f\x7f]*$")] | None


def media_range(header, size):
    matched = re.fullmatch(r"bytes=([0-9]{0,20})-([0-9]{0,20})", header)
    if matched:
        start, end = matched.groups()
        if start:
            first = int(start)
            last = min(int(end), size - 1) if end else size - 1
            if first <= last:
                return first, last
        elif end and int(end) > 0:
            return max(size - int(end), 0), size - 1
    raise HTTPException(416, "요청한 파일 범위를 제공할 수 없습니다.",
                        headers={"Content-Range": f"bytes */{size}", "Accept-Ranges": "bytes"})


def create_capture_router(store, require_write_access, *, training_store=None):
    router = APIRouter(prefix="/api/captures", tags=["patrol captures"])

    def add_training_status(items):
        if training_store is None or not items:
            return
        keys = [(item["run_id"], item["id"]) for item in items]
        try:
            samples = training_store.capture_samples(keys)
        except sqlite3.Error:
            return  # Capture playback remains available if the training database is unavailable.
        for item in items:
            item["training_sample"] = samples.get((str(item["run_id"]), item["id"]))

    @router.get("")
    def records(offset: Annotated[int, Query(ge=0)] = 0,
                limit: Annotated[int, Query(ge=1, le=60)] = 12,
                run_id: Annotated[int | None, Query(gt=0, le=2**64 - 1)] = None,
                day: Annotated[date | None, Query(alias="date")] = None):
        dates = None
        if day is not None:
            if day.year < 1001:
                raise HTTPException(422, "촬영 날짜를 확인해 주세요.")
            dates = korean_day(day)
        result = store.records(offset, limit, run_id=run_id, dates=dates)
        add_training_status(result["items"])
        return result

    @router.patch("/collection", dependencies=[Depends(require_write_access)])
    def collection(change: CollectionUpdate):
        store.set_enabled(change.enabled)
        return {"collection_enabled": store.is_enabled()}

    @router.get("/{run_id}/{capture_id}")
    def record(run_id: Annotated[int, Path(gt=0, le=2**64 - 1)], capture_id: UUID):
        item = store.record(run_id, capture_id.hex)
        if item is None:
            raise HTTPException(404, "촬영 기록을 찾을 수 없습니다.")
        add_training_status([item])
        return item

    @router.patch("/{run_id}/{capture_id}/video-name", dependencies=[Depends(require_write_access)])
    def rename_video(run_id: Annotated[int, Path(gt=0, le=2**64 - 1)], capture_id: UUID, change: VideoNameUpdate):
        name = change.video_name or None
        if not store.rename_video(run_id, capture_id.hex, name):
            raise HTTPException(404, "이 촬영 기록에 저장된 영상이 없습니다.")
        return {"video_name": name}

    @router.delete("/{run_id}/{capture_id}", dependencies=[Depends(require_write_access)])
    def delete_record(run_id: Annotated[int, Path(gt=0, le=2**64 - 1)], capture_id: UUID):
        try:
            deleted = store.delete(run_id, capture_id.hex)
        except CapturePending as error:
            raise HTTPException(409, str(error)) from error
        if not deleted:
            raise HTTPException(404, "삭제할 촬영 기록을 찾을 수 없습니다.")
        return {"deleted": True}

    @router.get("/{run_id}/{capture_id}/{kind}")
    def media(request: Request, run_id: int, capture_id: UUID, kind: Literal["photo", "video"]):
        media_kind, media_type = (PHOTO, "image/jpeg") if kind == "photo" else (VIDEO, "video/webm")
        size = store.media_size(run_id, capture_id.hex, media_kind)
        if not size:
            raise HTTPException(404, "촬영 파일을 찾을 수 없습니다.")
        first, last, status = 0, size - 1, 200
        headers = {"Accept-Ranges": "bytes", "Cache-Control": "private, no-store"}
        if request_range := request.headers.get("range"):
            first, last = media_range(request_range, size)
            status = 206
            headers["Content-Range"] = f"bytes {first}-{last}/{size}"
        headers["Content-Length"] = str(last - first + 1)
        return StreamingResponse(store.media_bytes(run_id, capture_id.hex, media_kind, first, last),
                                 status_code=status, media_type=media_type, headers=headers)

    return router
