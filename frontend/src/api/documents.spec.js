import { beforeEach, expect, it, vi } from "vitest";
import { createExtraction, sendChatMessage } from "./documents.js";
import { requestJson } from "./client.js";

vi.mock("./client.js", () => ({ requestJson: vi.fn(), requestUpload: vi.fn() }));
beforeEach(() => vi.clearAllMocks());

it("將本次欄位以 selected_fields 陣列送到辨識 API，包含模板套用後的修改", async () => {
  const fields = ["日期", "金額", "自訂欄位"];
  const result = { fields: { 日期: "2026-09-11", 金額: 0, 自訂欄位: null }, response_id: "RESP_1" };
  requestJson.mockResolvedValue(result);

  // 欄位包在 fields 裡，另外帶回 response_id 當作 AI 助手的對話起點。
  expect(await createExtraction({ documentId: "owner/20260911/invoice.pdf", fields })).toEqual(result);

  const [path, options] = requestJson.mock.calls[0];
  expect(path).toBe("/api/v1/documents/extractions");
  expect(options.method).toBe("POST");
  expect(JSON.parse(options.body)).toEqual({
    document_id: "owner/20260911/invoice.pdf",
    selected_fields: fields,
    user_message: expect.any(String),
  });
});

it("追問只送訊息與上一輪的 response_id，不帶文件或附件", async () => {
  await sendChatMessage({ message: "金額正確嗎？", previousResponseId: "RESP_1" });
  expect(requestJson.mock.lastCall[0]).toBe("/api/v1/chat/completions");
  expect(JSON.parse(requestJson.mock.lastCall[1].body)).toEqual({
    user_message: "金額正確嗎？", previous_response_id: "RESP_1",
  });
});

it("沒有 response_id 時仍送出，由後端回 409 告訴前端助手不可用", async () => {
  await sendChatMessage({ message: "還沒辨識" });
  expect(JSON.parse(requestJson.mock.lastCall[1].body)).toEqual({
    user_message: "還沒辨識", previous_response_id: null,
  });
});
