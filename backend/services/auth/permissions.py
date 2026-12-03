import logging

import pyodbc
from fastapi import Depends, HTTPException

from services.auth.auth import get_current_user
from services.auth.user_store import upsert_user

logger = logging.getLogger(__name__)


def get_user_profile(current_user: dict = Depends(get_current_user)) -> dict:
    claims = current_user["claims"]
    oid = claims.get("oid")
    if not oid:
        raise HTTPException(status_code=401, detail="登入資訊缺少使用者識別碼")
    try:
        return upsert_user(
            oid,
            claims.get("preferred_username") or claims.get("email") or "",
            claims.get("name"),
        )
    except (pyodbc.Error, ValueError):
        logger.error("MSSQL user profile is unavailable")
        raise HTTPException(status_code=503, detail="無法讀取使用者權限，請稍後重試") from None


def require_account_admin(profile: dict = Depends(get_user_profile)) -> dict:
    if not profile.get("admin_account", False):
        raise HTTPException(status_code=403, detail="需要管理員權限才能管理帳號")
    return profile
