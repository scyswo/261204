import os

from pathlib import Path
from dotenv import load_dotenv


BASE_DIR = Path(__file__).resolve().parent

load_dotenv(BASE_DIR.parent / ".env")

# 上傳白名單：新增支援格式只需改這裡。
SUPPORTED_EXTENSIONS = (
    ".pdf",
    ".png",
    ".jpg",
    ".jpeg",
)

MEDIA_TYPES = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
}

LIBRECHAT_BASE_URL = os.getenv("LIBRECHAT_BASE_URL")
LIBRECHAT_AGENT_ID = os.getenv("LIBRECHAT_AGENT_ID")

# Entra ID（Azure AD）：驗證 React 帶來的 Access Token 用
ENTRA_TENANT_ID = os.getenv("ENTRA_TENANT_ID")
ENTRA_CLIENT_ID = os.getenv("ENTRA_CLIENT_ID")
ENTRA_REQUIRED_SCOPE = os.getenv("ENTRA_REQUIRED_SCOPE", "access_as_user")

ENTRA_JWKS_URL = f"https://login.microsoftonline.com/{ENTRA_TENANT_ID}/discovery/v2.0/keys"
ENTRA_ISSUER = f"https://login.microsoftonline.com/{ENTRA_TENANT_ID}/v2.0"


# 上傳文件實體存放位置：專案根目錄/upload_file/{使用者oid}/{YYYYMMDD}/{檔名_時間戳}.ext
PROJECT_ROOT = BASE_DIR.parent.parent
DEFAULT_DOCUMENT_ROOT = PROJECT_ROOT / "upload_file"

# 空值使用預設目錄；相對路徑固定相對於專案，避免受啟動時 cwd 影響。
_document_root_setting = os.getenv("DOCUMENT_ROOT", "").strip()
_document_root_path = Path(_document_root_setting) if _document_root_setting else DEFAULT_DOCUMENT_ROOT
DOCUMENT_ROOT = (
    _document_root_path if _document_root_path.is_absolute() else PROJECT_ROOT / _document_root_path
).resolve()

DOCUMENT_ROOT.mkdir(
    parents=True,
    exist_ok=True,
)

# 檢查 LibreChat 設定是否完整，若缺少必要設定則拋出 RuntimeError
def validate_librechat_settings() -> None:
    missing = []

    if not LIBRECHAT_BASE_URL:
        missing.append("LIBRECHAT_BASE_URL")

    if not LIBRECHAT_AGENT_ID:
        missing.append("LIBRECHAT_AGENT_ID")

    if missing:
        raise RuntimeError(
            f"缺少 LibreChat 設定：{', '.join(missing)}"
        )


# 檢查 Entra ID 設定是否完整，若缺少必要設定則拋出 RuntimeError
def validate_entra_settings() -> None:
    missing = []

    if not ENTRA_TENANT_ID:
        missing.append("ENTRA_TENANT_ID")

    if not ENTRA_CLIENT_ID:
        missing.append("ENTRA_CLIENT_ID")

    if missing:
        raise RuntimeError(
            f"缺少 Entra ID 設定：{', '.join(missing)}"
        )
