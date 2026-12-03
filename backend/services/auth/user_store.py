"""MSSQL 使用者資料；權限由資料庫管理，不接受登入資料覆寫。"""
from database.db_conn import get_mssql_connection


def upsert_user(oid: str, email: str, name: str | None) -> dict:
    conn = get_mssql_connection()
    try:
        cursor = conn.cursor()
        # 鎖住 oid 的索引範圍，避免同時登入時重複新增。
        cursor.execute(
            "SELECT oid FROM dbo.app_users WITH (UPDLOCK, HOLDLOCK) WHERE oid = ?",
            oid,
        )
        if cursor.fetchone():
            cursor.execute(
                """UPDATE dbo.app_users SET email = ?, name = ?,
                last_login_at = SYSUTCDATETIME() WHERE oid = ?""",
                email, name, oid,
            )
        else:
            cursor.execute(
                "INSERT INTO dbo.app_users (oid, email, name) VALUES (?, ?, ?)",
                oid, email, name,
            )
        cursor.execute(
            "SELECT oid, email, name, can_manage_tests, admin_account FROM dbo.app_users WHERE oid = ?",
            oid,
        )
        row = cursor.fetchone()
        user = {
            "oid": row[0], "email": row[1], "name": row[2],
            "can_manage_tests": bool(row[3]), "admin_account": bool(row[4]),
        }
        conn.commit()
        return user
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def list_users() -> list[dict]:
    conn = get_mssql_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT oid, email, name, can_manage_tests, admin_account FROM dbo.app_users ORDER BY name, email, oid")
        return [_profile(row) for row in cursor.fetchall()]
    finally:
        conn.close()


def _profile(row) -> dict:
    return {
        "oid": row[0], "email": row[1], "name": row[2],
        "can_manage_tests": bool(row[3]), "admin_account": bool(row[4]),
    }


def set_test_permission(oid: str, enabled: bool) -> dict | None:
    conn = get_mssql_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """UPDATE dbo.app_users SET can_manage_tests = ?
            OUTPUT inserted.oid, inserted.email, inserted.name,
                   inserted.can_manage_tests, inserted.admin_account
            WHERE oid = ?""",
            enabled, oid,
        )
        row = cursor.fetchone()
        conn.commit()
        return _profile(row) if row else None
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
