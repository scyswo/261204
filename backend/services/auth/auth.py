import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt.exceptions import InvalidTokenError

from config.settings import (
    ENTRA_CLIENT_ID,
    ENTRA_ISSUER,
    ENTRA_JWKS_URL,
    ENTRA_REQUIRED_SCOPE,
)

security = HTTPBearer()

# 快取 Entra ID 的簽章金鑰（JWKS），預設 5 分鐘內重複使用同一份，不用每次請求都打微軟拿
_jwk_client = jwt.PyJWKClient(ENTRA_JWKS_URL)


def decode_entra_token(token: str) -> dict:
    try:
        signing_key = _jwk_client.get_signing_key_from_jwt(token)

        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            # App ID URI 版本（api://{client_id}）跟純 GUID 都要接受
            audience=[ENTRA_CLIENT_ID, f"api://{ENTRA_CLIENT_ID}"],
            issuer=ENTRA_ISSUER,
        )

    except InvalidTokenError:
        raise HTTPException(
            status_code=401,
            detail="Access Token 無效或已過期",
        )

    scopes = payload.get("scp", "").split()

    if ENTRA_REQUIRED_SCOPE not in scopes:
        raise HTTPException(
            status_code=403,
            detail=f"Access Token 缺少必要權限：{ENTRA_REQUIRED_SCOPE}",
        )

    return payload


# FastAPI 依賴：驗證 Authorization: Bearer <Entra Access Token>
# 回傳原始 token（要轉發給下游服務時用）跟解碼後的 claims
async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> dict:
    token = credentials.credentials

    return {
        "token": token,
        "claims": decode_entra_token(token),
    }
