import asyncio
from copy import deepcopy
import json
import logging
from time import monotonic_ns

LOG = logging.getLogger(__name__)


class StatusUpdates:
    """Share one status sampler and send snapshots only when they change."""

    def __init__(self, read_status):
        self._read_status = read_status
        self._lock = asyncio.Lock()
        self._changed = asyncio.Event()
        self._payload = None
        self._revision = 0
        self._message = b""

    async def refresh(self):
        async with self._lock:
            current = await asyncio.to_thread(self._read_status)
            if current != self._payload:
                payload = deepcopy(current)
                # Keep revisions ordered even when the backend restarts on this host.
                revision = max(self._revision + 1, monotonic_ns() // 1_000)
                message = json.dumps({**payload, "revision": revision}, separators=(",", ":"), allow_nan=False)
                self._payload = payload
                self._revision = revision
                self._message = f"data: {message}\n\n".encode("utf-8")
                changed, self._changed = self._changed, asyncio.Event()
                changed.set()
            return {**self._payload, "revision": self._revision}

    async def watch(self):
        reported = False
        while True:
            try:
                await self.refresh()
                reported = False
            except (OSError, ValueError) as error:
                if not reported:
                    LOG.warning("Could not refresh the console status. Will retry: %s", error)
                    reported = True
            run = (self._payload or {}).get("run")
            await asyncio.sleep(0.4 if run and run.get("active") else 1.1)

    async def events(self):
        if self._payload is None:
            await self.refresh()
        sent = None
        while True:
            if sent != self._revision:
                sent = self._revision
                yield self._message
                continue
            try:
                await asyncio.wait_for(self._changed.wait(), timeout=15)
            except asyncio.TimeoutError:
                yield b": keepalive\n\n"
