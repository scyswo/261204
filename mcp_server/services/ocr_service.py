import io
import os
from pathlib import Path
from dotenv import load_dotenv
from azure.core.credentials import AzureKeyCredential
from azure.ai.documentintelligence import DocumentIntelligenceClient

load_dotenv(Path(__file__).parent / ".env")

endpoint = os.getenv("OCR_ENDPOINT")
key = os.getenv("OCR_API_KEY")

client = DocumentIntelligenceClient(
    endpoint=endpoint,
    credential=AzureKeyCredential(key)
)


def run_ocr(file_content: bytes) -> dict:
    poller = client.begin_analyze_document(
        "prebuilt-read",
        body=io.BytesIO(file_content)
    )

    result = poller.result()

    pages = []

    for page in result.pages:
        lines = []

        if page.lines:
            for line in page.lines:
                lines.append(line.content)

        pages.append({
            "page_number": page.page_number,
            "lines": lines
        })

    return {
        "content": result.content,
        "page_count": len(result.pages),
        "pages": pages
    }