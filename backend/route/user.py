from uuid import UUID

import pyodbc
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, StrictBool

from services.auth.permissions import get_user_profile, require_account_admin
from services.auth.user_store import list_users, set_test_permission

router = APIRouter(tags=["user"])


class TestPermissionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    can_manage_tests: StrictBool


@router.get("/user")
def get_user(profile: dict = Depends(get_user_profile)):
    return profile


@router.get("/users")
def get_users(admin: dict = Depends(require_account_admin)):
    try:
        return list_users()
    except (pyodbc.Error, ValueError):
        raise HTTPException(status_code=503, detail="無法讀取帳號清單，請稍後重試") from None


@router.patch("/users/{oid}/test-permission")
def update_test_permission(oid: UUID, request: TestPermissionUpdate, admin: dict = Depends(require_account_admin)):
    try:
        user = set_test_permission(str(oid), request.can_manage_tests)
    except (pyodbc.Error, ValueError):
        raise HTTPException(status_code=503, detail="無法更新測試權限，請稍後重試") from None
    if user is None:
        raise HTTPException(status_code=404, detail="找不到此帳號，請確認使用者已登入過系統")
    return user
