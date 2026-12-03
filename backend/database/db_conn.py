import os
from pathlib import Path

import pyodbc
from dotenv import load_dotenv


load_dotenv(Path(__file__).resolve().parents[1] / ".env")


def get_mssql_connection() -> pyodbc.Connection:
    """建立 MSSQL 連線，使用完畢後請呼叫 close()。"""

    required = ("MSSQL_SERVER", "MSSQL_DATABASE", "MSSQL_USER", "MSSQL_PASSWORD")
    settings = {name: os.getenv(name) for name in required}
    missing = [name for name, value in settings.items() if not value]
    if missing:
        raise ValueError(f"缺少 MSSQL 連線設定：{', '.join(missing)}")

    trust_certificate = os.getenv("MSSQL_TRUST_SERVER_CERTIFICATE", "no").lower()
    if trust_certificate not in ("yes", "no"):
        raise ValueError("MSSQL_TRUST_SERVER_CERTIFICATE 必須為 yes 或 no")

    ssl_certificate = os.getenv("MSSQL_SSL_CERTIFICATE", "true").strip().lower()
    if ssl_certificate not in ("true", "false"):
        raise ValueError("MSSQL_SSL_CERTIFICATE 必須為 true 或 false")

    parameters = {
        "DRIVER": os.getenv("MSSQL_DRIVER", "ODBC Driver 18 for SQL Server"),
        "SERVER": settings["MSSQL_SERVER"],
        "DATABASE": settings["MSSQL_DATABASE"],
        "UID": settings["MSSQL_USER"],
        "PWD": settings["MSSQL_PASSWORD"],
        "Encrypt": "yes" if ssl_certificate == "true" else "no",
        "TrustServerCertificate": trust_certificate,
    }
    # 包住並跳脫 ODBC 值，避免密碼中的分號被當成其他連線參數。
    connection_string = ";".join(
        key + "={" + value.replace("}", "}}") + "}"
        for key, value in parameters.items()
    )
    return pyodbc.connect(connection_string, timeout=10, autocommit=False)
