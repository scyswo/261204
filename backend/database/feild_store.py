"""欄位範本的 MSSQL 存取（對應 database/003_field_templates.sql 的 dbo.field_templates）。

清單包含 system 共用範本與登入者自己的範本；修改與刪除僅限擁有者。

欄位清單在資料庫裡是 fields_json（NVARCHAR(MAX)）這一欄的 JSON 字串，
進出資料庫時由這一層負責轉換，上層拿到的一律是 list[str]。
"""

import json

from database.db_conn import get_mssql_connection


class TemplateNameTaken(Exception):
    """同一個使用者已經有同名的範本。"""


# SELECT 與 OUTPUT 共用同一組欄位順序，_to_template 依這個順序取值。
_COLUMNS = "id, template_name, fields_json, created_at, updated_at, user_oid"
_INSERTED_COLUMNS = ", ".join(f"inserted.{column}" for column in _COLUMNS.split(", "))


def list_templates(user_oid: str) -> list[dict]:
    """共用系統範本與這個使用者的範本，照建立時間排序。"""

    conn = get_mssql_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            f"""SELECT {_COLUMNS} FROM dbo.field_templates
            WHERE user_oid = ? OR user_oid = N'system' ORDER BY created_at, id""",
            user_oid,
        )
        return [_to_template(row) for row in cursor.fetchall()]
    finally:
        conn.close()


def create_template(user_oid: str, name: str, fields: list[str]) -> dict:
    """新增一個範本；同一個使用者已經有同名範本時丟 TemplateNameTaken。"""

    conn = get_mssql_connection()
    try:
        cursor = conn.cursor()
        # 鎖住這個使用者的同名範圍，兩個分頁同時按儲存也只會成功一個。
        cursor.execute(
            """SELECT id FROM dbo.field_templates WITH (UPDLOCK, HOLDLOCK)
            WHERE user_oid = ? AND template_name = ?""",
            user_oid, name,
        )
        if cursor.fetchone():
            raise TemplateNameTaken(name)

        # id、created_at、updated_at 都由資料庫的預設值產生，
        # 用 OUTPUT 直接把那一列帶回來，不必再查一次。
        cursor.execute(
            f"""INSERT INTO dbo.field_templates (user_oid, template_name, fields_json)
            OUTPUT {_INSERTED_COLUMNS}
            VALUES (?, ?, ?)""",
            user_oid, name, _dump_fields(fields),
        )
        row = cursor.fetchone()
        conn.commit()
        return _to_template(row)
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def update_template(
    user_oid: str,
    template_id: str,
    name: str | None = None,
    fields: list[str] | None = None,
) -> dict | None:
    """改名稱或換欄位（兩個都可以只給一個）。找不到範本時回 None。"""

    if name is None and fields is None:
        raise ValueError("沒有要更新的內容")

    conn = get_mssql_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """SELECT id FROM dbo.field_templates WITH (UPDLOCK, HOLDLOCK)
            WHERE user_oid = ? AND id = ?""",
            user_oid, template_id,
        )
        if not cursor.fetchone():
            # 只做過 SELECT，沒有東西要留下來；但交易已經開著，要收掉才會放開鎖。
            conn.rollback()
            return None

        if name is not None:
            cursor.execute(
                """SELECT id FROM dbo.field_templates WITH (UPDLOCK, HOLDLOCK)
                WHERE user_oid = ? AND template_name = ? AND id <> ?""",
                user_oid, name, template_id,
            )
            if cursor.fetchone():
                raise TemplateNameTaken(name)

        # 只更新這次有給的欄位，沒給的維持原樣。
        assignments = ["updated_at = SYSUTCDATETIME()"]
        parameters: list = []
        if name is not None:
            assignments.append("template_name = ?")
            parameters.append(name)
        if fields is not None:
            assignments.append("fields_json = ?")
            parameters.append(_dump_fields(fields))

        cursor.execute(
            f"""UPDATE dbo.field_templates SET {", ".join(assignments)}
            OUTPUT {_INSERTED_COLUMNS}
            WHERE user_oid = ? AND id = ?""",
            *parameters, user_oid, template_id,
        )
        row = cursor.fetchone()
        conn.commit()
        return _to_template(row)
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def delete_template(user_oid: str, template_id: str) -> bool:
    """刪掉一個範本；有刪到才回 True。"""

    conn = get_mssql_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            "DELETE FROM dbo.field_templates WHERE user_oid = ? AND id = ?",
            user_oid, template_id,
        )
        deleted = cursor.rowcount > 0
        conn.commit()
        return deleted
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _to_template(row) -> dict:
    return {
        # pyodbc 的 UNIQUEIDENTIFIER 可能是 uuid.UUID，轉成字串才好直接丟回前端。
        "id": str(row[0]),
        "name": row[1],
        "fields": _load_fields(row[2]),
        "created_at": row[3],
        "updated_at": row[4],
        "is_system": row[5] == "system",
    }


def _dump_fields(fields: list[str]) -> str:
    # ensure_ascii=False：中文欄位名在資料庫裡要看得懂，不要變成 \uXXXX。
    return json.dumps(fields, ensure_ascii=False)


def _load_fields(fields_json: str) -> list[str]:
    """把 fields_json 還原成欄位清單。

    這一欄是 NVARCHAR(MAX)，資料庫不會幫我們檢查內容。真的遇到壞掉的資料時
    當作沒有欄位就好，不要讓一筆壞資料害整份範本清單都讀不出來。
    """

    try:
        fields = json.loads(fields_json)
    except (TypeError, ValueError):
        return []

    if not isinstance(fields, list):
        return []

    return [field for field in fields if isinstance(field, str)]
