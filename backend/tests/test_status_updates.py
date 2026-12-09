import asyncio
import json
import unittest

from backend.status_updates import StatusUpdates


class StatusUpdatesTests(unittest.IsolatedAsyncioTestCase):
    async def test_unchanged_status_stays_quiet_and_clients_share_the_latest_update(self):
        current = {"database": False, "run": None}
        updates = StatusUpdates(current.copy)
        first = await updates.refresh()
        first_client = updates.events()
        second_client = updates.events()
        self.assertEqual(event_status(await anext(first_client)), first)
        self.assertEqual(event_status(await anext(second_client)), first)

        pending = asyncio.create_task(anext(first_client))
        try:
            self.assertEqual(await updates.refresh(), first)
            done, _ = await asyncio.wait({pending}, timeout=0.03)
            self.assertFalse(done)

            current.update(database=True, run={"active": True, "phase": "takeoff"})
            latest = await updates.refresh()
            self.assertGreater(latest["revision"], first["revision"])
            self.assertEqual(event_status(await asyncio.wait_for(pending, timeout=1)), latest)
            self.assertEqual(event_status(await asyncio.wait_for(anext(second_client), timeout=1)), latest)
        finally:
            if not pending.done():
                pending.cancel()
                await asyncio.gather(pending, return_exceptions=True)
            await first_client.aclose()
            await second_client.aclose()

        reconnect = updates.events()
        self.assertEqual(event_status(await anext(reconnect)), latest)
        await reconnect.aclose()


def event_status(message):
    return json.loads(message.removeprefix(b"data: "))
