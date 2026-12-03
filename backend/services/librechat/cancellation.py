import asyncio

from fastapi import HTTPException, Request


async def cancel_on_disconnect(request: Request, operation):
    """After body parsing, close the upstream request when the caller disconnects.

    Cancelling the operation unwinds httpx's client context, including while
    waiting for response headers, and closes the LibreChat connection.
    """
    async def disconnected():
        while True:
            message = await request.receive()
            if message["type"] == "http.disconnect":
                return

    work = asyncio.create_task(operation)
    watcher = asyncio.create_task(disconnected())
    try:
        done, _ = await asyncio.wait({work, watcher}, return_when=asyncio.FIRST_COMPLETED)
        if watcher in done:
            watcher.result()
            raise HTTPException(status_code=499, detail="用戶端已停止請求")
        return await work
    finally:
        for task in (work, watcher):
            if not task.done():
                task.cancel()
        await asyncio.gather(work, watcher, return_exceptions=True)
