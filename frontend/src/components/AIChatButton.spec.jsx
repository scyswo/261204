import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, create } from "react-test-renderer";
import AIChatButton from "./AIChatButton.jsx";
import { sendChatMessage } from "../api/documents.js";

vi.mock("../api/documents.js", () => ({ sendChatMessage: vi.fn() }));
let renderer;
const keyHandlers = new Set();
const node = { focus: vi.fn(), scrollIntoView: vi.fn() };
const button = (label) => renderer.root.findByProps({ "aria-label": label, type: "button" });
const panel = () => renderer.root.findAllByType("section");

beforeEach(async () => {
  vi.clearAllMocks();
  keyHandlers.clear();
  vi.stubGlobal("window", {
    addEventListener: (event, handler) => { if (event === "keydown") keyHandlers.add(handler); },
    removeEventListener: (event, handler) => keyHandlers.delete(handler),
  });
  await act(async () => {
    renderer = create(<AIChatButton documentId="DOC_TEST" responseId="RESP_EXTRACTION" />, { createNodeMock: () => node });
  });
});
afterEach(async () => {
  await act(async () => renderer.unmount());
  vi.unstubAllGlobals();
});

async function send(text = "金額對嗎？") {
  await act(async () => renderer.root.findByProps({ "aria-label": "輸入訊息" }).props.onChange({ target: { value: text } }));
  await act(async () => renderer.root.findByType("form").props.onSubmit({ preventDefault: vi.fn() }));
}

async function beginSend(text = "金額對嗎？") {
  await act(async () => renderer.root.findByProps({ "aria-label": "輸入訊息" }).props.onChange({ target: { value: text } }));
  // 保留未完成的請求，測試 loading 畫面，再由測試主動 resolve/reject。
  await act(async () => { void renderer.root.findByType("form").props.onSubmit({ preventDefault: vi.fn() }); });
}

it("收合、浮動、展開、還原與重新開啟", async () => {
  expect(panel()).toHaveLength(0);
  await act(async () => button("AI 助手").props.onClick());
  expect(panel()[0].props.className).toBe("agent-panel");
  await act(async () => button("放大 AI 助手").props.onClick());
  expect(panel()[0].props.className).toContain("agent-panel-expanded");
  expect(button("AI 助手").props.hidden).toBe(true);
  await act(async () => button("還原浮動對話框").props.onClick());
  expect(panel()[0].props.className).toBe("agent-panel");
  await act(async () => button("收合 AI 助手").props.onClick());
  expect(panel()).toHaveLength(0);
  expect(button("AI 助手").props.hidden).toBe(false);
  await act(async () => button("AI 助手").props.onClick());
  expect(panel()[0].props.className).toBe("agent-panel");
});

it("切換顯示模式不清空對話或未送出的文字", async () => {
  sendChatMessage.mockResolvedValue({ message: "回覆內容" });
  await act(async () => button("AI 助手").props.onClick());
  await send("測試訊息");
  await act(async () => renderer.root.findByProps({ "aria-label": "輸入訊息" }).props.onChange({ target: { value: "未送出草稿" } }));
  await act(async () => button("放大 AI 助手").props.onClick());
  expect(renderer.root.findByProps({ "aria-label": "輸入訊息" }).props.value).toBe("未送出草稿");
  expect(JSON.stringify(renderer.toJSON())).toContain("回覆內容");
  await act(async () => button("收合 AI 助手").props.onClick());
  await act(async () => button("AI 助手").props.onClick());
  expect(renderer.root.findByProps({ "aria-label": "輸入訊息" }).props.value).toBe("未送出草稿");
  expect(JSON.stringify(renderer.toJSON())).toContain("回覆內容");
  expect(sendChatMessage).toHaveBeenCalledTimes(1);
});

it("展開模式可用 Escape 收合，焦點回到聊天圖示", async () => {
  await act(async () => button("AI 助手").props.onClick());
  await act(async () => button("放大 AI 助手").props.onClick());
  node.focus.mockClear();
  await act(async () => { for (const handler of keyHandlers) handler({ key: "Escape" }); });
  expect(panel()).toHaveLength(0);
  expect(node.focus).toHaveBeenCalled();
});

it("AI 助手不提供任何附件入口", async () => {
  await act(async () => button("AI 助手").props.onClick());
  expect(renderer.root.findAllByProps({ type: "file" })).toHaveLength(0);
  expect(renderer.root.findAllByProps({ "aria-label": "上傳對話附件" })).toHaveLength(0);
  expect(renderer.root.findAllByProps({ "aria-label": "移除對話附件" })).toHaveLength(0);
  expect(renderer.root.findByProps({ "aria-label": "輸入訊息" }).props.onPaste).toBeUndefined();
});

it("尚未辨識就不能提問，辨識完成後才解鎖", async () => {
  await act(async () => renderer.update(<AIChatButton documentId="DOC_TEST" responseId={null} />));
  await act(async () => button("AI 助手").props.onClick());
  expect(renderer.root.findByProps({ "aria-label": "輸入訊息" }).props.disabled).toBe(true);
  expect(renderer.root.findByProps({ type: "submit" }).props.disabled).toBe(true);
  expect(JSON.stringify(renderer.toJSON())).toContain("請先完成一次文件辨識");
  await send("還沒辨識就提問");
  expect(sendChatMessage).not.toHaveBeenCalled();

  await act(async () => renderer.update(<AIChatButton documentId="DOC_TEST" responseId="RESP_EXTRACTION" />));
  expect(renderer.root.findByProps({ "aria-label": "輸入訊息" }).props.disabled).toBe(false);
  sendChatMessage.mockResolvedValue({ message: "可以了" });
  await send("辨識後提問");
  expect(sendChatMessage).toHaveBeenCalledTimes(1);
});

it("追問延續辨識那一輪的對話，不再夾帶文件", async () => {
  await act(async () => button("AI 助手").props.onClick());
  sendChatMessage.mockResolvedValueOnce({ message: "第一則回覆", response_id: "RESP_1" });
  await send("第一個問題");
  expect(sendChatMessage.mock.lastCall[0]).toEqual({ message: "第一個問題", previousResponseId: "RESP_EXTRACTION" });

  sendChatMessage.mockResolvedValueOnce({ message: "第二則回覆", response_id: "RESP_2" });
  await send("接續提問");
  expect(sendChatMessage.mock.lastCall[0]).toEqual({ message: "接續提問", previousResponseId: "RESP_1" });
  expect(JSON.stringify(renderer.toJSON())).toContain("第一則回覆");
  expect(JSON.stringify(renderer.toJSON())).toContain("第二則回覆");
});

it("換檔案後對話清空，不留上一份文件的訊息", async () => {
  await act(async () => button("AI 助手").props.onClick());
  sendChatMessage.mockResolvedValueOnce({ message: "舊文件的回覆", response_id: "RESP_1" });
  await send("舊文件的問題");
  expect(JSON.stringify(renderer.toJSON())).toContain("舊文件的回覆");

  // App 換檔案時會先把 documentId 與 responseId 都清成 null。
  await act(async () => renderer.update(<AIChatButton documentId={null} responseId={null} />));
  expect(JSON.stringify(renderer.toJSON())).not.toContain("舊文件的回覆");

  // 新文件辨識完也不該把舊訊息帶回來。
  await act(async () => renderer.update(<AIChatButton documentId="DOC_NEXT" responseId="RESP_NEXT" />));
  expect(JSON.stringify(renderer.toJSON())).not.toContain("舊文件的回覆");
});

it("不提供新增對話，對話一律跟著辨識那一輪走", async () => {
  await act(async () => button("AI 助手").props.onClick());
  expect(renderer.root.findAllByProps({ "aria-label": "新增對話" })).toHaveLength(0);
});

it("重新辨識取消舊請求，並改接新的那一輪對話", async () => {
  await act(async () => button("AI 助手").props.onClick());
  let oldReply;
  let oldSignal;
  sendChatMessage.mockImplementationOnce((payload, { signal }) => {
    oldSignal = signal;
    return new Promise(resolve => { oldReply = resolve; });
  });
  await beginSend("舊問題");
  await act(async () => renderer.update(<AIChatButton documentId="DOC_NEXT" responseId="RESP_NEXT" />));
  expect(oldSignal.aborted).toBe(true);
  let newReply;
  sendChatMessage.mockImplementationOnce(() => new Promise(resolve => { newReply = resolve; }));
  await beginSend("新文件問題");
  expect(sendChatMessage.mock.lastCall[0]).toEqual({ message: "新文件問題", previousResponseId: "RESP_NEXT" });
  await act(async () => oldReply({ message: "過期回覆" }));
  expect(JSON.stringify(renderer.toJSON())).not.toContain("過期回覆");
  expect(renderer.root.findAllByProps({ "aria-label": "AI 正在回覆" })).toHaveLength(1);
  await act(async () => newReply({ message: "新回覆" }));
  expect(JSON.stringify(renderer.toJSON())).toContain("新回覆");
});

it("等待期間顯示 loading，收到回覆後消失", async () => {
  await act(async () => button("AI 助手").props.onClick());
  let complete;
  sendChatMessage.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
  await beginSend("請說明");
  expect(renderer.root.findAllByProps({ "aria-label": "AI 正在回覆" })).toHaveLength(1);
  expect(button("停止回覆").props.disabled).not.toBe(true);
  await act(async () => complete({ message: "回覆內容" }));
  expect(renderer.root.findAllByProps({ "aria-label": "AI 正在回覆" })).toHaveLength(0);
  expect(JSON.stringify(renderer.toJSON())).toContain("回覆內容");
});

it("請求失敗顯示錯誤訊息", async () => {
  await act(async () => button("AI 助手").props.onClick());
  let fail;
  sendChatMessage.mockImplementationOnce(() => new Promise((resolve, reject) => { fail = reject; }));
  await beginSend();
  await act(async () => fail(new Error("連線失敗")));
  expect(renderer.root.findAllByProps({ "aria-label": "AI 正在回覆" })).toHaveLength(0);
  expect(JSON.stringify(renderer.toJSON())).toContain("連線失敗");
});

it("每一輪都帶上畫面現況的欄位，並接在前一輪的對話後面", async () => {
  const fields = [{ name: "編號", value: "00123" }, { name: "金額", value: "0" }];
  await act(async () => renderer.update(<AIChatButton documentId="DOC_TEST" responseId="RESP_EXTRACTION" resultFields={fields} onResultFieldsChange={vi.fn()} />));
  await act(async () => button("AI 助手").props.onClick());
  sendChatMessage.mockResolvedValue({ message: "相同", response_id: "RESP_1", applied: [], fields });
  await send("原始文件與辨識金額是否相同？");
  expect(sendChatMessage.mock.lastCall[0]).toEqual({ message: "原始文件與辨識金額是否相同？", previousResponseId: "RESP_EXTRACTION", fields });

  // 提問與修改共用同一條對話線，所以下一輪要接在剛才那一輪之後
  sendChatMessage.mockResolvedValue({ message: "是 0", response_id: "RESP_2", applied: [], fields });
  await send("金額多少？");
  expect(sendChatMessage.mock.lastCall[0].previousResponseId).toBe("RESP_1");
});

it("修改被擋下來時保留對話並說明原因，欄位不動", async () => {
  const fields = [{ name: "金額", value: "100" }];
  const onResultFieldsChange = vi.fn();
  await act(async () => renderer.update(<AIChatButton documentId="DOC_TEST" responseId="RESP_EXTRACTION" resultFields={fields} onResultFieldsChange={onResultFieldsChange} />));
  await act(async () => button("AI 助手").props.onClick());
  sendChatMessage.mockResolvedValue({
    message: "好的，我幫你刪掉。", response_id: "RESP_1", applied: [], fields,
    edit_error: "找不到欄位「地址」",
  });
  await send("把地址刪掉");
  expect(onResultFieldsChange).not.toHaveBeenCalled();
  const rendered = JSON.stringify(renderer.toJSON());
  expect(rendered).toContain("好的，我幫你刪掉。");
  expect(rendered).toContain("找不到欄位「地址」");
});

it("AI 修改欄位後套用到結果並可復原，之後結果再變動就收起復原", async () => {
  const fields = [{ name: "金額", value: "100" }];
  const updated = [{ name: "金額", value: "1200" }, { name: "備註", value: "已核對" }];
  const onResultFieldsChange = vi.fn();
  const render = (current) => act(async () => renderer.update(
    <AIChatButton documentId="DOC_TEST" responseId="RESP_EXTRACTION" resultFields={current} onResultFieldsChange={onResultFieldsChange} />
  ));
  await render(fields);
  await act(async () => button("AI 助手").props.onClick());
  sendChatMessage.mockResolvedValue({
    message: "好的",
    response_id: "RESP_1",
    applied: [{ action: "update", name: "金額", value: "1200" }, { action: "add", name: "備註", value: "已核對" }],
    fields: updated,
  });
  await send("把金額改成 1200，再加個備註：已核對");
  expect(onResultFieldsChange).toHaveBeenCalledWith(updated);

  // 上層套用後，變更摘要與復原鈕都要出現
  await render(updated);
  const changes = renderer.root.findByProps({ className: "agent-message-changes" });
  expect(changes.findByType("span").children.join("")).toContain("已更新 金額：1200、新增 備註：已核對");
  const undo = renderer.root.findAllByType("button").find((node) => node.children.includes("復原"));
  await act(async () => undo.props.onClick());
  expect(onResultFieldsChange).toHaveBeenLastCalledWith(fields);

  // 結果已經不是這次修改的版本，復原鈕就不該再出現
  await render(fields);
  expect(renderer.root.findAllByType("button").some((node) => node.children.includes("復原"))).toBe(false);
});

it("Enter 送出、Shift + Enter 與選字中的 Enter 都不送出，換行內容會一併送出", async () => {
  await act(async () => button("AI 助手").props.onClick());
  sendChatMessage.mockResolvedValue({ message: "OK" });
  const box = () => renderer.root.findByProps({ "aria-label": "輸入訊息" });
  const type = (value) => act(async () => box().props.onChange({ target: { value } }));
  const press = (event) => act(async () => box().props.onKeyDown({ key: "Enter", preventDefault: vi.fn(), ...event }));

  await type("第一行");
  await press({ shiftKey: true });
  expect(sendChatMessage).not.toHaveBeenCalled();

  // 中文輸入法用 Enter 確認候選字，這時不能把打到一半的內容送出去
  await press({ nativeEvent: { isComposing: true } });
  await press({ keyCode: 229, nativeEvent: {} });
  expect(sendChatMessage).not.toHaveBeenCalled();

  await type("第一行\n第二行");
  await press({ nativeEvent: {} });
  expect(sendChatMessage.mock.lastCall[0].message).toBe("第一行\n第二行");
});

it.each(["chat", "edit"])("停止 %s 請求後可再次送出，較晚回覆不會套用", async (mode) => {
  const onResultFieldsChange = vi.fn();
  if (mode === "edit") {
    await act(async () => renderer.update(
      <AIChatButton documentId="DOC_TEST" responseId="RESP_EXTRACTION" resultFields={[{ name: "金額", value: "100" }]} onResultFieldsChange={onResultFieldsChange} />
    ));
  }
  await act(async () => button("AI 助手").props.onClick());
  const api = sendChatMessage;
  let finish;
  let signal;
  api.mockImplementationOnce((payload, options) => {
    signal = options.signal;
    return new Promise(resolve => { finish = resolve; });
  });
  await beginSend("第一個問題");
  await act(async () => button("停止回覆").props.onClick());
  expect(signal.aborted).toBe(true);
  expect(renderer.root.findByProps({ "aria-label": "輸入訊息" }).props.disabled).toBe(false);
  expect(JSON.stringify(renderer.toJSON())).toContain("第一個問題");
  expect(JSON.stringify(renderer.toJSON())).toContain("已停止回覆");
  await act(async () => finish({ message: "過期答案", response_id: "RESP_LATE", applied: [{ action: "delete", name: "金額" }], fields: [] }));
  expect(onResultFieldsChange).not.toHaveBeenCalled();
  expect(JSON.stringify(renderer.toJSON())).not.toContain("過期答案");
  sendChatMessage.mockResolvedValue({ message: "新答案", response_id: "RESP_NEW", applied: [], fields: [] });
  await send("第二個問題");
  expect(JSON.stringify(renderer.toJSON())).toContain("新答案");
});

it("停止造成 AbortError 時不顯示錯誤訊息", async () => {
  await act(async () => button("AI 助手").props.onClick());
  sendChatMessage.mockImplementationOnce((payload, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("Cancelled", "AbortError")), { once: true });
  }));
  await beginSend();
  await act(async () => button("停止回覆").props.onClick());
  expect(JSON.stringify(renderer.toJSON())).not.toContain("發生錯誤");
  expect(renderer.root.findAllByProps({ "aria-label": "AI 正在回覆" })).toHaveLength(0);
});
