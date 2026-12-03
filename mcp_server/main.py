import logging
import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

from mcp.server.mcpserver import MCPServer  # noqa: E402
from tools.ocr_tool import register_ocr_tools  # noqa: E402
import uvicorn  # noqa: E402

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    handlers=[
        logging.FileHandler(BASE_DIR / "mcp_server.log"),
        logging.StreamHandler(),
    ],
)

logger = logging.getLogger(__name__)


def create_mcp_server() -> MCPServer:
    mcp = MCPServer("Microsoft OCR MCP")

    register_ocr_tools(mcp)

    # Temporary diagnostic: log the raw tool-call arguments exactly as the
    # client sent them, before they get bound (and silently dropped if the
    # key names don't match) to ocr_document's declared parameters.
    # Remove once the real argument shape LibreChat sends is confirmed.
    original_call_tool = mcp.call_tool

    async def logged_call_tool(name, arguments, context=None):
        logger.info("RAW tool call %r arguments=%r", name, arguments)
        return await original_call_tool(name, arguments, context)

    mcp.call_tool = logged_call_tool

    return mcp

# uvicorn's reload spawns a fresh subprocess that re-imports this module by
# string, so the ASGI app must exist at module level rather than only inside
# `__main__`.
mcp = create_mcp_server()
app = mcp.streamable_http_app(
    host="0.0.0.0",
    stateless_http=True,
    json_response=True,
    # 1024 * 1024 * 1024 = 1GB
    max_request_body_size=1024 * 1024 * 1024,
)

if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=int(os.getenv("PORT", "8889")),
        reload=os.getenv("RELOAD", "false").lower() == "true",
    )