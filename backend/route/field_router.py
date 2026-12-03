"""「我的範本」的 CRUD，對接前端 api/fields.js 的 /api/v1/field-presets。

清單包含 DB 中的系統範本，寫入操作僅限登入者自己的範本。
前端不需要、也不可以指定要操作誰的範本。
"""

from uuid import UUID

import pyodbc
from fastapi import APIRouter, Depends, HTTPException

from database.feild_store import (
    TemplateNameTaken,
    create_template,
    delete_template,
    list_templates,
    update_template,
)
from schemas.field_schemas import (
    FieldTemplate,
    FieldTemplateCreate,
    FieldTemplateDeleted,
    FieldTemplateList,
    FieldTemplateUpdate,
)
from services.auth.auth import get_current_user

router = APIRouter(tags=["field-presets"])

# 連不到資料庫時對使用者說的話；細節留在後端 log，不要回給前端。
DB_UNAVAILABLE = "無法存取欄位範本，請稍後重試"

NOT_FOUND = "找不到這個範本，可能已經在別的地方被刪掉了"


def current_oid(current_user: dict = Depends(get_current_user)) -> str:
    oid = current_user["claims"].get("oid")
    if not oid:
        raise HTTPException(status_code=401, detail="登入資訊缺少使用者識別碼")
    return oid


@router.get("/field-presets")
def get_field_presets(oid: str = Depends(current_oid)) -> FieldTemplateList:
    try:
        templates = list_templates(oid)
    except (pyodbc.Error, ValueError):
        raise HTTPException(status_code=503, detail=DB_UNAVAILABLE) from None

    return FieldTemplateList(presets=[FieldTemplate(**template) for template in templates])


@router.post("/field-presets", status_code=201)
def create_field_preset(
    request: FieldTemplateCreate,
    oid: str = Depends(current_oid),
) -> FieldTemplate:
    try:
        template = create_template(oid, request.name, request.fields)
    except TemplateNameTaken:
        raise HTTPException(
            status_code=409,
            detail=f"已經有一個叫「{request.name}」的範本了，請換個名稱",
        ) from None
    except (pyodbc.Error, ValueError):
        raise HTTPException(status_code=503, detail=DB_UNAVAILABLE) from None

    return FieldTemplate(**template)


@router.patch("/field-presets/{template_id}")
def update_field_preset(
    template_id: UUID,
    request: FieldTemplateUpdate,
    oid: str = Depends(current_oid),
) -> FieldTemplate:
    try:
        template = update_template(oid, str(template_id), request.name, request.fields)
    except TemplateNameTaken:
        raise HTTPException(
            status_code=409,
            detail=f"已經有一個叫「{request.name}」的範本了，請換個名稱",
        ) from None
    except (pyodbc.Error, ValueError):
        raise HTTPException(status_code=503, detail=DB_UNAVAILABLE) from None

    if template is None:
        raise HTTPException(status_code=404, detail=NOT_FOUND)

    return FieldTemplate(**template)


@router.delete("/field-presets/{template_id}")
def delete_field_preset(
    template_id: UUID,
    oid: str = Depends(current_oid),
) -> FieldTemplateDeleted:
    try:
        deleted = delete_template(oid, str(template_id))
    except (pyodbc.Error, ValueError):
        raise HTTPException(status_code=503, detail=DB_UNAVAILABLE) from None

    if not deleted:
        raise HTTPException(status_code=404, detail=NOT_FOUND)

    # 回 204 的話前端 requestJson() 會在 response.json() 這一步炸掉，
    # 所以這裡給一個最小的 JSON body。
    return FieldTemplateDeleted(id=str(template_id))
