"""讀取已上傳文件，供聊天與欄位辨識共用。"""

import base64
import mimetypes
from pathlib import Path

from fastapi import HTTPException

from config.settings import DOCUMENT_ROOT


def find_document(
    document_id: str,
    owner_oid: str,
) -> Path | None:
    """依 document_id（相對路徑 "{oid}/{日期}/{檔名_時間戳}.ext"）在 DOCUMENT_ROOT 下定位檔案。

    document_id 的第一段必須等於 owner_oid，且解析後的路徑必須落在 DOCUMENT_ROOT 之內，
    避免使用者存取他人檔案或利用 ".." 跳出儲存目錄。
    """

    relative_path = Path(document_id)

    if not relative_path.parts or relative_path.parts[0] != owner_oid:
        return None

    file_path = (DOCUMENT_ROOT / relative_path).resolve()

    if not file_path.is_relative_to(DOCUMENT_ROOT):
        return None
    if not file_path.is_file():
        return None

    return file_path

def read_document_file(
    document_id: str | None,
    owner_oid: str | None,
) -> tuple[str, str, str]:
    """檢查文件存取權並回傳 (Base64 內容, 檔名, MIME type)。"""
    file_path = find_document(document_id, owner_oid) if document_id and owner_oid else None
    if not file_path:
        raise HTTPException(status_code=404, detail=f"找不到文件：{document_id}")

    try:
        file_base64 = base64.b64encode(file_path.read_bytes()).decode("utf-8")
    except FileNotFoundError as error:
        # 文件可能在查找後、讀取前被移除。
        raise HTTPException(status_code=404, detail=f"找不到文件：{document_id}") from error

    filename = file_path.name
    mime_type = mimetypes.guess_type(filename)[0] or "application/pdf"
    return file_base64, filename, mime_type
