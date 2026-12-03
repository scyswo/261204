"""依本次欄位建立 LangChain 輸出 schema，僅回傳驗證通過的 JSON。"""

import json
import re
from typing import Literal

from langchain_core.output_parsers import PydanticOutputParser
from pydantic import BaseModel, ConfigDict, Field, JsonValue, ValidationError, create_model


def create_extraction_parser(selected_fields: list[str] | None) -> PydanticOutputParser:
    if not selected_fields or any(not field.strip() for field in selected_fields):
        raise ValueError("請至少指定一個非空白的辨識欄位")
    if len(set(selected_fields)) != len(selected_fields):
        raise ValueError("辨識欄位不可重複")

    # 使用 alias 保留中文、空白及 model_dump 等任意欄位名稱。
    schema = create_model(
        "ExtractedFields",
        __config__=ConfigDict(extra="forbid", strict=True, allow_inf_nan=False),
        **{
            f"field_{index}": (JsonValue, Field(..., alias=name))
            for index, name in enumerate(selected_fields)
        },
    )
    return PydanticOutputParser(pydantic_object=schema)


def _unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("JSON 包含重複的欄位")
        result[key] = value
    return result


def _reject_constant(value):
    raise ValueError(f"不是有效 JSON 數值：{value}")


def _parse_strict(parser: PydanticOutputParser, content: str):
    text = content.strip()
    fence = re.fullmatch(r"```(?:json)?\s*\n?(.*?)\s*```", text, flags=re.DOTALL | re.IGNORECASE)
    if fence:
        text = fence.group(1)

    # LangChain 的一般 JSON parser 會容忍不完整 JSON；先拒絕截斷、
    # 重複 key、NaN 與說明文字，避免將模型未完成的內容當成成功結果。
    data = json.loads(text, object_pairs_hook=_unique_object, parse_constant=_reject_constant)
    return parser.parse(json.dumps(data, ensure_ascii=False, allow_nan=False))


def parse_extraction_output(parser: PydanticOutputParser, content: str) -> dict:
    return _parse_strict(parser, content).model_dump(mode="json", by_alias=True)


class FieldEditOperation(BaseModel):
    """AI 對單一欄位提出的修改。value 對 delete 無意義，會被忽略。"""

    model_config = ConfigDict(extra="forbid")

    action: Literal["add", "update", "delete"]
    name: str
    value: JsonValue = None


class FieldEditPlan(BaseModel):
    """助手在回覆最後附上的修改區塊。"""

    model_config = ConfigDict(extra="forbid")

    operations: list[FieldEditOperation] = Field(default_factory=list)


_FENCED_BLOCK = re.compile(r"```(?:json)?\s*\n?(.*?)```", flags=re.DOTALL | re.IGNORECASE)


def split_field_operations(
    content: str,
) -> tuple[str, list[FieldEditOperation] | None, str | None]:
    """把助手的回覆拆成 (顯示用文字, 操作清單, 解析錯誤)。

    助手平常只回自然語言，要改欄位時才在最後附一個 ```json 區塊。
    因此這裡的區塊是「可有可無」的：找不到就整段當成純對話回傳，
    不會像辨識那樣要求整個回覆都是 JSON。

    只認最後一個區塊，而且必須是帶 operations 的物件，
    避免使用者請助手「印出結果 JSON」時被誤判成要修改。
    """

    matches = list(_FENCED_BLOCK.finditer(content))
    if not matches:
        return content.strip(), None, None

    block = matches[-1]

    try:
        data = json.loads(
            block.group(1),
            object_pairs_hook=_unique_object,
            parse_constant=_reject_constant,
        )
    except ValueError:
        # 不是合法 JSON 就當作對話的一部分（例如助手在示範程式碼）。
        return content.strip(), None, None

    if not isinstance(data, dict) or "operations" not in data:
        return content.strip(), None, None

    text = (content[: block.start()] + content[block.end() :]).strip()

    try:
        plan = FieldEditPlan.model_validate(data)
    except ValidationError:
        # 區塊是給我們的，但內容不合格式：保留對話，由上層說明沒有套用。
        return text, None, "修改指令的格式不正確，這次沒有調整任何欄位。"

    return text, plan.operations, None
