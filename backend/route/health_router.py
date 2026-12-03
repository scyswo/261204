from fastapi import APIRouter
from config.settings import (
    LIBRECHAT_BASE_URL,
    LIBRECHAT_AGENT_ID,
    validate_librechat_settings
)

router = APIRouter(
    prefix="/health",
    tags=["health"],
)

@router.get("")
async def health():
    return {
        "status": 200
    }

@router.get("/ready")
async def readiness():
    
    validate_librechat_settings()

    return {
        "status": "LibreChat 資訊完整" ,
        "checks": checks,
    }