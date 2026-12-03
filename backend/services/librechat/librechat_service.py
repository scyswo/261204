import httpx

from config.settings import (
    LIBRECHAT_BASE_URL,
    LIBRECHAT_AGENT_ID,
)
from schemas.chat_schemas import LibreChatError
from utils.utils import strip_code_fence

async def call_librechat(
    user_message: str,
    access_token: str,
    file_base64: str | None = None,
    filename: str = "document.pdf",
    mime_type: str = "application/pdf",
    previous_response_id: str | None = None,
) -> httpx.Response:

    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
    }

    base_url = LIBRECHAT_BASE_URL.rstrip("/")
    url = f"{base_url}/api/agents/v1/responses"

    # 圖片不當成檔案，用 input_image（純字串，物件寫法會 400）；PDF 用 input_file。
    # 兩者都統一走 /responses，都支援 previous_response_id 延續多輪對話。
    content = [{"type": "input_text", "text": user_message}]
    if file_base64:
        if mime_type.startswith("image/"):
            content.append({
                "type": "input_image",
                "image_url": f"data:{mime_type};base64,{file_base64}",
            })
        else:
            content.append({
                "type": "input_file",
                "filename": filename,
                "file_data": f"data:{mime_type};base64,{file_base64}",
            })

    payload = {
        "model": LIBRECHAT_AGENT_ID,
        "input": [{"type": "message", "role": "user", "content": content}],
        "store": True,
        "stream": False,
    }
    if previous_response_id:
        payload["previous_response_id"] = previous_response_id

    try:
        async with httpx.AsyncClient(
            timeout=180.0
        ) as client:
            response = await client.post(
                url,
                headers=headers,
                json=payload,
            )

    except httpx.RequestError as e:
        raise LibreChatError(
            f"無法連線 LibreChat：{e}"
        ) from e

    if response.status_code != 200:
        raise LibreChatError(
            f"LibreChat API 呼叫失敗，"
            f"status_code={response.status_code}, "
            f"response={response.text}"
        )

    return response

def extract_message_content(response: httpx.Response) -> str:
    """從 Responses API 回應取出 Agent 回覆的純文字。"""

    body = response.json()

    for item in body.get("output", []):
        if item.get("type") != "message":
            continue

        for part in item.get("content", []):
            if part.get("type") in ("output_text", "text"):
                return part.get("text", "")

    raise LibreChatError(
        f"無法從 LibreChat 回應中取得內容，response={response.text}"
    )


def extract_response_id(response: httpx.Response) -> str | None:
    """取出這次回應的 id，供下一輪當作 previous_response_id 延續對話。"""

    return response.json().get("id")
