from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

# 對齊 dbo.field_templates.template_name NVARCHAR(100)，
# 太長的名字在資料庫會被截斷或直接寫不進去，先在這裡擋掉。
MAX_TEMPLATE_NAME_LENGTH = 100


class ExtractionField(BaseModel):
    key: str
    label: str
    type: Literal[
        "string",
        "number",
        "date",
        "boolean"
    ]


class FieldDefinition(BaseModel):
    fields: list[ExtractionField]


def _clean_name(value: str) -> str:
    name = value.strip()
    if not name:
        raise ValueError("範本名稱不可以是空白")
    return name


def _clean_fields(value: list[str]) -> list[str]:
    """去掉前後空白與重複的欄位，並保留使用者原本排的順序。

    前端在自訂欄位模式已經做過一次（parseFields.js），這裡再做一次是因為
    後端不能假設呼叫的人一定是自家前端。
    """

    cleaned: list[str] = []
    for field in value:
        name = field.strip()
        if name and name not in cleaned:
            cleaned.append(name)

    if not cleaned:
        raise ValueError("範本至少要有一個欄位")

    return cleaned


class FieldTemplateCreate(BaseModel):
    """新增一個「我的範本」。"""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(max_length=MAX_TEMPLATE_NAME_LENGTH)
    fields: list[str]

    _normalize_name = field_validator("name")(_clean_name)
    _normalize_fields = field_validator("fields")(_clean_fields)


class FieldTemplateUpdate(BaseModel):
    """改名稱或換欄位。兩個都是選填，但不能兩個都不給。"""

    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, max_length=MAX_TEMPLATE_NAME_LENGTH)
    fields: list[str] | None = None

    @field_validator("name")
    @classmethod
    def _normalize_name(cls, value: str | None) -> str | None:
        return None if value is None else _clean_name(value)

    @field_validator("fields")
    @classmethod
    def _normalize_fields(cls, value: list[str] | None) -> list[str] | None:
        return None if value is None else _clean_fields(value)

    @model_validator(mode="after")
    def _require_any_change(self):
        if self.name is None and self.fields is None:
            raise ValueError("請至少提供 name 或 fields 其中一項")
        return self


class FieldTemplate(BaseModel):
    """回給前端的一個範本，形狀對齊 features/fields 裡的 preset。"""

    id: str
    name: str
    fields: list[str]
    # user_oid 為 system 的共用範本不能由使用者修改或刪除。
    is_system: bool = False
    created_at: datetime
    updated_at: datetime


class FieldTemplateList(BaseModel):
    # key 叫 presets 是為了對齊前端 api/fields.js 既有的 fetchFieldPresets()
    presets: list[FieldTemplate]


class FieldTemplateDeleted(BaseModel):
    id: str
