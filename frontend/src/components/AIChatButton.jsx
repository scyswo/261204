import { useEffect, useRef, useState } from "react";
import Icon from "./Icon.jsx";
import useDraggableTrigger from "./useDraggableTrigger.js";
import useResizablePanel from "./useResizablePanel.js";
import { sendChatMessage } from "../api/documents.js";

// 把已套用的操作寫成一句話，內容以後端實際套用的結果為準，不採信模型自己的說法。
function describeApplied(applied) {
  return applied
    .map((change) => change.action === "add" ? `新增 ${change.name}：${change.value || "（空白）"}`
      : change.action === "update" ? `更新 ${change.name}：${change.value || "（空白）"}`
      : `刪除 ${change.name}`)
    .join("、");
}

// 助手只做「辨識之後的追問」：文件只在辨識那一輪送給 Agent，這裡一律延續同一段對話。
// responseId 是那一輪的 id，沒有它代表使用者還沒辨識過，助手不可用。
// 建議問題寫死在前端，不另外呼叫 Agent 產生——多一輪呼叫只為了生四個問題並不划算。
// 依有沒有欄位分兩組：有欄位是發票辨識，沒有是一般文件辨識。
const FIELD_QUESTIONS = [
  "幫我確認辨識結果是否正確",
  "有哪些欄位沒有擷取到？",
  "整理這次辨識的重點",
  "這份文件共有幾頁？",
];

const DOCUMENT_QUESTIONS = [
  "這份文件的主要內容是什麼？",
  "列出文件中的重要日期",
  "整理這份文件的重點條列",
  "這份文件有哪些限制或條款？",
];

export default function AIChatButton({ documentId, responseId = null, resultFields = null, onResultFieldsChange }) {
  const activeRequest = useRef(null);
  const canEditResult = Boolean(resultFields);
  const canSend = Boolean(responseId);
  const contextVersion = useRef(0);
  const previousResponseId = useRef(responseId);
  const [viewMode, setViewMode] = useState("collapsed");
  const open = viewMode !== "collapsed";
  const expanded = viewMode === "expanded";
  const wasOpen = useRef(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const trigger = useRef(null);
  const panel = useRef(null);
  const { triggerProps, panelStyle, headerProps } = useDraggableTrigger(trigger, panel, open && !expanded);
  // 只有展開成側欄時才需要調寬；浮動模式是用 useDraggableTrigger 移動位置
  const { handleProps: resizeHandleProps } = useResizablePanel(expanded);
  const close = useRef(null);
  const messagesEnd = useRef(null);
  const inputBox = useRef(null);

  useEffect(() => {
    if (!open) {
      if (wasOpen.current) trigger.current?.focus();
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
    close.current?.focus();
    function escape(event) {
      if (event.key === "Escape") {
        setViewMode("collapsed");
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [open]);

  useEffect(() => {
    messagesEnd.current?.scrollIntoView({ block: "end" });
  }, [messages, open, expanded, isSending]);

  // 換行後把輸入框撐高，超過上限才改成自己捲動（CSS 的 max-height）。
  useEffect(() => {
    const box = inputBox.current;
    if (!box?.style) return;
    box.style.height = "auto";
    box.style.height = `${box.scrollHeight}px`;
  }, [input, open, expanded]);

  useEffect(() => {
    contextVersion.current += 1;
    // 重新辨識或換文件都會拿到新的 responseId，對話要從那一輪重新接起來，
    // 否則 AI 會沿用舊文件的記憶。
    previousResponseId.current = responseId;
    setIsSending(false);
    return () => {
      contextVersion.current += 1;
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [documentId, responseId]);

  // 換檔案就把畫面上的訊息一起清掉：新的那一輪對話談的不是同一份文件，
  // 留著歷史會變成使用者看得到、AI 卻已經不記得。
  // 換檔案時 App 會先把 documentId 設成 null，所以這裡看得到變動。
  useEffect(() => {
    setMessages([]);
  }, [documentId]);

  function handleStop() {
    if (!activeRequest.current) return;
    contextVersion.current += 1;
    activeRequest.current.abort();
    activeRequest.current = null;
    setIsSending(false);
    setMessages((previous) => [...previous, { role: "assistant", text: "已停止回覆" }]);
  }

  // Enter 送出、Shift + Enter 換行。
  // 中文輸入法選字時按的 Enter 只是確認候選字，這時不能當成送出，
  // 否則使用者會把打到一半的字送出去。
  function handleInputKeyDown(event) {
    if (event.key !== "Enter" || event.shiftKey) return;
    if (event.nativeEvent?.isComposing || event.keyCode === 229) return;
    handleSend(event);
  }

  async function handleSend(event, presetText) {
    event.preventDefault();

    const text = (presetText ?? input).trim();
    if (!text || activeRequest.current || isSending || !canSend) return;
    const version = contextVersion.current;
    const controller = new AbortController();
    activeRequest.current = controller;

    setMessages((previous) => [...previous, { role: "user", text }]);
    setInput("");
    setIsSending(true);

    try {
      // 一律走同一支對話端點，修改才能跟提問待在同一段對話裡（靠 previousResponseId
      // 延續）。助手只有在使用者要求改欄位時才會回 applied，其餘就是普通對話。
      const previousFields = resultFields;
      const response = await sendChatMessage(
        {
          message: text,
          previousResponseId: previousResponseId.current,
          ...(previousFields ? { fields: previousFields } : {}),
        },
        { signal: controller.signal }
      );
      if (version !== contextVersion.current) return;

      if (response.response_id) previousResponseId.current = response.response_id;
      const applied = response.applied ?? [];
      if (applied.length > 0) onResultFieldsChange(response.fields);

      setMessages((previous) => [
        ...previous,
        // appliedFields 留著是為了判斷「這次修改是否仍是結果的現況」，
        // 之後只要有人再改過（手動或 AI），參考就不同，復原鈕自動收起來。
        {
          role: "assistant",
          text: response.message,
          applied,
          editError: response.edit_error ?? null,
          previousFields,
          appliedFields: response.fields,
        }
      ]);
    } catch (error) {
      if (version !== contextVersion.current) return;
      setMessages((previous) => [
        ...previous,
        { role: "assistant", text: `發生錯誤：${error.message}`, isError: true }
      ]);
    } finally {
      if (activeRequest.current === controller) activeRequest.current = null;
      if (version === contextVersion.current) setIsSending(false);
    }
  }

  return (
    <>
      {open && (
        <section ref={panel} style={panelStyle} id="ai-assistant" className={`agent-panel${expanded ? " agent-panel-expanded" : ""}`} aria-label="AI 助手">
          {/* 左緣的拖曳把手：往左拖變寬、往右拖變窄，方向鍵也可以調 */}
          {expanded && <div {...resizeHandleProps} />}

          <div className="agent-header" {...headerProps}>
            <span>
              <Icon name="chat" /> AI 助手
            </span>
            <div className="agent-header-actions">
              <button
                type="button"
                className="icon-button"
                aria-label={expanded ? "還原浮動對話框" : "放大 AI 助手"}
                title={expanded ? "還原浮動對話框" : "放大 AI 助手"}
                aria-pressed={expanded}
                onClick={() => setViewMode(expanded ? "floating" : "expanded")}
              >
                <Icon name={expanded ? "restore" : "maximize"} />
              </button>
              <button
                type="button"
                ref={close}
                className="icon-button"
                aria-label="收合 AI 助手"
                title="收合 AI 助手"
                onClick={() => setViewMode("collapsed")}
              >
                <Icon name="close" />
              </button>
            </div>
          </div>

          <div className="agent-mode-controls">
            <p role="status">
              {canSend
                ? `可針對這次的辨識結果提問${canEditResult ? "或請 AI 修改欄位" : ""}。`
                : "請先完成一次文件辨識，才能使用 AI 助手。"}
            </p>
          </div>
          <div className="agent-messages">
            {messages.length === 0 && (
              <div className="agent-intro">
                <div className="agent-greeting">
                  <Icon name="sparkles" size={24} />
                  <div>
                    <strong>你好！我是你的 AI 文件助手</strong>
                  </div>
                </div>

                {canSend && (
                  <div className="agent-suggestions">
                    <p className="agent-suggestions-label">你可以試著問我：</p>
                    {(canEditResult ? FIELD_QUESTIONS : DOCUMENT_QUESTIONS).map((question) => (
                      <button
                        key={question}
                        type="button"
                        className="agent-suggestion"
                        disabled={isSending}
                        onClick={(event) => handleSend(event, question)}
                      >
                        <span>{question}</span>
                        <Icon name="chevronRight" size={16} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {messages.map((message, index) => (
              <div
                key={index}
                className={`agent-message agent-message-${message.role}${
                  message.isError ? " agent-message-error" : ""
                }`}
              >
                <div className="agent-message-text">{message.text}</div>
                {message.applied?.length > 0 && (
                  <div className="agent-message-changes">
                    <span>已{describeApplied(message.applied)}，請核對後重新確認結果。</span>
                    {message.appliedFields === resultFields && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        disabled={isSending}
                        onClick={() => onResultFieldsChange(message.previousFields)}
                      >
                        復原
                      </button>
                    )}
                  </div>
                )}
                {message.editError && (
                  <div className="agent-message-changes">
                    <span>這次沒有調整欄位：{message.editError}</span>
                  </div>
                )}
              </div>
            ))}
            {isSending && (
              <div className="agent-message agent-message-assistant agent-thinking" role="status" aria-live="polite" aria-label="AI 正在回覆">
                <span className="agent-thinking-dots" aria-hidden="true"><span /><span /><span /></span>
                <span>AI 正在回覆…</span>
              </div>
            )}
            <div ref={messagesEnd} />
          </div>

          <form className="agent-input-row" onSubmit={handleSend}>
            <textarea
              ref={inputBox}
              rows={1}
              className="agent-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="輸入訊息…（Shift + Enter 換行）"
              aria-label="輸入訊息"
              disabled={isSending || !canSend}
            />
            {isSending ? (
              <button
                type="button"
                className="btn btn-primary agent-send"
                aria-label="停止回覆"
                title="停止回覆"
                onClick={handleStop}
              >
                <span aria-hidden="true">■</span> 停止
              </button>
            ) : <button
              type="submit"
              className="btn btn-primary agent-send"
              disabled={isSending || !canSend || !input.trim()}
            >
              送出
            </button>}
          </form>
        </section>
      )}
      <button
        ref={trigger}
        {...triggerProps}
        className="agent-trigger"
        hidden={expanded}
        type="button"
        title="AI 助手（可拖曳移動）"
        aria-label="AI 助手"
        aria-expanded={open}
        aria-controls={open ? "ai-assistant" : undefined}
        onClick={() => setViewMode(open ? "collapsed" : "floating")}
      >
        <Icon name="chat" size={26} />
      </button>
    </>
  );
}
