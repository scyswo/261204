from fastapi import FastAPI

from route.health_router import router as health_router
from route.documents_router import router as documents_router
from route.field_router import router as field_router
from route.user import router as user_router
# TODO: extractions_router 尚未實作（route/ 下還沒有對應檔案），實作後在這裡補上 import 與 include_router

app = FastAPI(
    title="Document Agent Backend PoC",
    version="0.1.0",
)

API_PREFIX = "/api/v1"

app.include_router(health_router, prefix=API_PREFIX)
app.include_router(documents_router, prefix=API_PREFIX)
app.include_router(user_router, prefix=API_PREFIX)
app.include_router(field_router, prefix=API_PREFIX)
