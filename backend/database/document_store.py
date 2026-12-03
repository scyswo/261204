"""Persist uploaded document metadata in MSSQL."""

from database.db_conn import get_mssql_connection


def create_document_record(document_id: str, uid: str, filename: str, filetype: str) -> None:
    conn = get_mssql_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """INSERT INTO dbo.document_records (document_id, uid, filenname, filetype)
            VALUES (?, ?, ?, ?)""",
            document_id, uid, filename, filetype,
        )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
