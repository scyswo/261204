import mimetypes
import logging
import pyodbc
from langchain_core.exceptions import OutputParserException
from datetime import datetime
from pathlib import Path
from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from config.settings import DOCUMENT_ROOT, SUPPORTED_EXTENSIONS, validate_librechat_settings
from schemas.chat_schemas import *
from schemas.document_schemas import *
from services.auth.auth import get_current_user
from services.auth.permissions import get_user_profile
from database.document_store import create_document_record
from starlette.concurrency import run_in_threadpool
from services.librechat.librechat_service import call_librechat, extract_message_content, extract_response_id
from services.librechat.cancellation import cancel_on_disconnect
from services.document.document_service import find_document, read_document_file
from services.document.structured_output import (
    create_extraction_parser,
    parse_extraction_output,
    split_field_operations,
)
from services.document.result_edit_service import (
    FieldOperationError,
    apply_field_operations,
    build_result_edit_prompt,
)

router = APIRouter(tags=["documents"])
logger = logging.getLogger(__name__)

#上傳檔案
@router.post("/documents/upload")
async def upload_document(
    file: UploadFile = File(...),
    profile: dict = Depends(get_user_profile),
)-> UploadResponse:

    if not file.filename:
        raise HTTPException(
            status_code=400,
            detail="檔案名稱格式是錯誤"
        )

    extension = Path(file.filename).suffix.lower()

    if extension not in SUPPORTED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="目前只支援 PDF、PNG、JPG、JPEG"
        )

    oid = profile["oid"]
    if not oid:
        raise HTTPException(status_code=401, detail="登入資訊缺少使用者識別碼")

    today = datetime.now().strftime("%Y%m%d")
    user_day_dir = DOCUMENT_ROOT / oid / today
    user_day_dir.mkdir(parents=True, exist_ok=True)

    stem = Path(file.filename).stem
    timestamp = datetime.now().strftime("%Y%m%d%H%M%S%f")
    stored_filename = f"{stem}_{timestamp}{extension}"

    save_path = user_day_dir / stored_filename
    document_id = f"{oid}/{today}/{stored_filename}"

    # NVARCHAR limits count UTF-16 code units, including surrogate pairs.
    if len(file.filename.encode("utf-16-le")) // 2 > 255 or len(document_id.encode("utf-16-le")) // 2 > 450:
        raise HTTPException(status_code=400, detail="檔案名稱過長，請縮短後重新上傳")

    try:
        with open(save_path, "wb") as output:
            while chunk := await file.read(1024 * 1024):
                output.write(chunk)

        await run_in_threadpool(
            create_document_record, document_id, oid, file.filename, extension[1:]
        )

    except (pyodbc.Error, ValueError):
        save_path.unlink(missing_ok=True)
        logger.exception("Failed to persist uploaded document metadata")
        raise HTTPException(
            status_code=503, detail="無法儲存文件紀錄，請稍後重新上傳"
        ) from None

    except Exception:
        if save_path.exists():
            save_path.unlink()

        logger.exception("Document upload failed")
        raise HTTPException(
            status_code=500,
            detail="文件上傳失敗，請稍後重試"
        ) from None

    finally:
        await file.close()

    return UploadResponse(
        document_id=document_id,
        file_name=file.filename,
        file_type=extension[1:],
        status=200
    )

#取得已上傳的原始文件內容，讓前端可以顯示預覽（PDF / 圖片）
@router.get("/documents/preview")
async def preview_document(
    document_id: str,
    current_user: dict = Depends(get_current_user),
):
    oid = current_user["claims"].get("oid")
    file_path = find_document(document_id, oid)
    if not file_path:
        raise HTTPException(
            status_code=404,
            detail=f"找不到文件：{document_id}"
        )

    media_type = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"

    return FileResponse(
        file_path,
        media_type=media_type,
        filename=file_path.name,
        content_disposition_type="inline",
    )

#依照使用者指定的欄位，執行一次文件辨識並回傳結構化結果
@router.post("/documents/extractions")
async def create_extraction(
    request: ExtractionRequest,
    current_user: dict = Depends(get_current_user),
):
    selected_fields = request.selected_fields
    file_base64, filename, mime_type = await run_in_threadpool(
        read_document_file, request.document_id, current_user["claims"].get("oid")
    )

    try:
        parser = create_extraction_parser(selected_fields)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error

    user_prompt = (
        "請從附件文件擷取指定欄位。只回傳符合下列 schema 的 JSON 物件，不要說明文字。"
        "所有指定欄位都必須包含，欄位名稱保持不變，不可增加其他欄位。"
        "文件找不到的值使用 null，不要猜測。重複明細可使用陣列，保留原始值與前導零。\n"
        + parser.get_format_instructions()
    )

    response = await call_librechat(
        user_prompt,
        current_user["token"],
        file_base64=file_base64,
        filename=filename,
        mime_type=mime_type,
    )
    if response.status_code not in (200, 201):
        raise HTTPException(status_code=502, detail="LibreChat API 呼叫失敗")

    try:
        content = extract_message_content(response)
        extracted_fields = parse_extraction_output(parser, content)
    except (ValueError, OutputParserException, LibreChatError) as error:
        raise HTTPException(
            status_code=502,
            detail="辨識結果不符合指定欄位的 JSON 格式，請重新辨識。",
        ) from error

    # response_id 是這段對話的起點：AI 助理之後的追問都靠它延續，
    # 所以辨識是唯一會夾帶文件的一輪，後續都不必再重送檔案。
    return JSONResponse(
        status_code=response.status_code,
        content={
            "fields": extracted_fields,
            "response_id": extract_response_id(response),
        },
    )


#辨識完成後的追問：只延續既有對話，不接受任何附件
@router.post("/chat/completions")
async def create_chat_completion(
    request: ChatCompletionRequest,
    http_request: Request,
    current_user: dict = Depends(get_current_user),
):
    # 對話一律由 /documents/extractions 開啟，這支端點沒有辦法自己產生上下文。
    # 沒有 previous_response_id 就代表前端還沒辨識過，AI 助理這時不該可用。
    if not request.previous_response_id:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "assistant_unavailable",
                "message": "AI 助理需要先完成一次文件辨識才能使用。",
            },
        )

    fields = [field.model_dump() for field in request.fields] if request.fields is not None else None
    user_message = request.user_message if fields is None else build_result_edit_prompt(fields, request.user_message)

    response = await cancel_on_disconnect(http_request, call_librechat(
        user_message,
        current_user["token"],
        previous_response_id=request.previous_response_id,
    ))
    content = extract_message_content(response)
    response_id = extract_response_id(response)

    if response.status_code == 200 or response.status_code == 201:
        # 助手平常只回自然語言；要改欄位時才會在最後附上修改區塊。
        # 修改失敗不能讓整輪對話失敗——助手講的話要留給使用者看，
        # response_id 也必須回傳，否則下一輪就接不上這段對話了。
        message, operations, edit_error = split_field_operations(content)
        applied = []

        if operations and fields is not None:
            try:
                fields, applied = apply_field_operations(fields, operations)
            except FieldOperationError as error:
                edit_error = str(error)

        return JSONResponse(
            status_code=response.status_code,
            content={
                "message": message,
                "response_id": response_id,
                # 沒有帶欄位進來就沒有可編輯的對象，回應維持單純的對話形狀。
                **({"applied": applied, "fields": fields} if fields is not None else {}),
                **({"edit_error": edit_error} if edit_error else {}),
            }
        )
    else:
        raise HTTPException(
            status_code=502,
            detail={
                "message": "LibreChat API 呼叫失敗",
                "status_code": response.status_code,
                "response": response.json()
            }
        )





    





