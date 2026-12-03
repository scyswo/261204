from pydantic import BaseModel


class LibreChatError(Exception):
    pass


class ExtractionRequest(BaseModel):
    """一次文件辨識。這裡是唯一會把原始文件送給 Agent 的入口。"""

    user_message: str
    document_id: str | None = None
    selected_fields: list[str] | None = None


class ResultField(BaseModel):
    name: str
    value: str = ""


class ChatCompletionRequest(BaseModel):
    """辨識完成後的追問。只延續既有對話，不接受任何附件。

    fields 是使用者畫面上當下的欄位內容（含手動改過的部分）。帶上它，
    助手才看得到最新狀態，也才有辦法在使用者要求時提出欄位修改。
    """

    user_message: str
    previous_response_id: str | None = None
    fields: list[ResultField] | None = None
