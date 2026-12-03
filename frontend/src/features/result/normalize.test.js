import test from "node:test";
import assert from "node:assert/strict";
import { normalizeResult, normalizeExtractionResult, buildExport } from "./normalize.js";

test("解析 JSON code fence，保留零值與空值，不猜測缺漏欄位", () => {
  const result = normalizeResult('```json\n{"fields":[{"name":"金額","value":0},{"name":"稅額","value":null}]}\n```', ["金額", "稅額", "日期"]);
  assert.equal(result.structured, true);
  assert.deepEqual(result.fields, [{ name: "金額", value: "0" }, { name: "稅額", value: "" }, { name: "日期", value: "" }]);
});

test("物件回應保留額外欄位與巢狀資料", () => {
  const result = normalizeResult({ 發票號碼: "00123", 明細: [{ 金額: 12 }] }, ["發票號碼"]);
  assert.deepEqual(result.fields, [{ name: "發票號碼", value: "00123" }, { name: "明細", value: '[{"金額":12}]' }]);
});

test("非 JSON 與不支援的陣列回應保留原文供人工處理", () => {
  for (const raw of ["發票號碼：AB123", '[{"unrecognized":42}]', "", "null"]) {
    const result = normalizeResult(raw, ["發票號碼"]);
    assert.equal(result.structured, false);
    assert.equal(result.raw, raw);
    assert.deepEqual(result.fields, [{ name: "發票號碼", value: "" }]);
  }
});

test("匯出使用修正後的欄位值與原文，完整保留換行及引號", () => {
  const fields = [{ name: "名稱", value: '修正後的「公司」\n第二行' }];
  const result = JSON.parse(buildExport({ fileName: "invoice.pdf", fields, raw: "原文", structured: false }));
  assert.deepEqual(result, { file_name: "invoice.pdf", fields, raw_response: "原文" });
  assert.equal(Object.hasOwn(JSON.parse(buildExport({ fileName: "invoice.pdf", fields, raw: "原文", structured: true })), "raw_response"), false);
});

test("辨識 API 的欄位 JSON 保留零、空值、明細與名為 fields/message 的欄位", () => {
  const result = normalizeExtractionResult({ fields: "00123", message: "原值", 金額: 0, 日期: null, 明細: [{ 數量: 2 }] }, ["fields", "message", "金額", "日期", "明細"]);
  assert.equal(result.structured, true);
  assert.deepEqual(result.fields, [
    { name: "fields", value: "00123" }, { name: "message", value: "原值" },
    { name: "金額", value: "0" }, { name: "日期", value: "" }, { name: "明細", value: '[{"數量":2}]' },
  ]);
});
