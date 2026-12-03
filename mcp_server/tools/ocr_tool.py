import base64
import binascii
import logging
from typing import Optional
from mcp.server.mcpserver import MCPServer

from services.ocr_service import run_ocr

logger = logging.getLogger(__name__)


def register_ocr_tools(
    mcp: MCPServer,
) -> None:

    @mcp.tool()
    def ocr_document(
        librechat_files: Optional[list[dict]] = None,
        conversation_id: str | None = None,
    ) -> dict:
        """
        Read a document using Microsoft OCR.

        Args:
            librechat_files:
                List of files to process.

        Returns:
            OCR text and page information.
        """

        _ = conversation_id
        if librechat_files is None:
            librechat_files = []

        logger.info(
            "ocr_document received %d file(s): %s",
            len(librechat_files),
            [
                {
                    "name": f.get("filename"),
                    "content_len": len(f.get("content_base64") or ""),
                    "keys": list(f.keys()),
                }
                for f in librechat_files
            ],
        )

        if not librechat_files:
            return {"success": False, "file_name": None, "error": "No file attached"}

        file_info = librechat_files[0]
        file_name = file_info.get("filename")
        file_content = file_info.get("content_base64")

        if file_content is None or file_name is None:
            return {
                "success": False,
                "file_name": file_name,
                "error": "Missing filename or content_base64",
            }

        try:
            content_bytes = base64.b64decode(
                file_content,
                validate=True,
            )

        except binascii.Error as exc:
            return {
                "success": False,
                "file_name": file_name,
                "error": f"Invalid base64 file_content: {exc}",
            }

        try:
            result = run_ocr(content_bytes)

            return {
                "success": True,
                "file_name": file_name,
                "ocr": result,
            }

        except Exception as exc:
            return {
                "success": False,
                "file_name": file_name,
                "error": str(exc),
            }