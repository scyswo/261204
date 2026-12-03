from pydantic import BaseModel, Field


class ConfirmField(BaseModel):
    field: str
    value: str | None = None


class ConfirmInvoice(BaseModel):
    pages: list[int] = Field(default_factory=list)
    fields: list[ConfirmField] = Field(default_factory=list)

class ConfirmRequest(BaseModel):
    invoices: list[ConfirmInvoice]


class UploadResponse(BaseModel):
    document_id: str
    file_name: str
    file_type: str
    status: int # 回傳狀態碼，200 表示成功，其他表示失敗