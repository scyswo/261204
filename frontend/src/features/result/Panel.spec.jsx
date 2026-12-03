import { useEffect, useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { act, create } from "react-test-renderer";
import ResultPanel from "./Panel.jsx";

let renderer;
const result = { structured: true, raw: "", fields: [{ name: "金額", value: "100" }, { name: "日期", value: "2026-09-11" }] };
const props = { result, isExtracting: false, fileName: "invoice.pdf", onClear: vi.fn() };

// 欄位內容與確認狀態已提升到 App.jsx，面板改成受控元件；
// 這個夾具重現上層的行為：修改就更新結果並讓「已確認」失效。
function Harness({ result: incoming = result, ...rest }) {
  const [current, setCurrent] = useState(incoming);
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => { setCurrent(incoming); setConfirmed(false); }, [incoming]);
  return (
    <ResultPanel
      {...props}
      {...rest}
      result={current}
      onResultChange={next => { setCurrent(next); setConfirmed(false); }}
      confirmed={confirmed}
      onConfirmedChange={setConfirmed}
    />
  );
}
const button = text => renderer.root.findAllByType("button").find(node => node.children.includes(text));
const byLabel = label => renderer.root.findByProps({ "aria-label": label });
const change = (label, value) => act(async () => byLabel(label).props.onChange({ target: { value } }));
afterEach(async () => { if (renderer) await act(async () => renderer.unmount()); vi.unstubAllGlobals(); });

it("預設唯讀，編輯後可新增刪除更新，匯出按鈕顯示預告", async () => {
  const alert = vi.fn();
  vi.stubGlobal("window", { alert });
  await act(async () => { renderer = create(<Harness />); });
  expect(button("匯出").props.disabled).toBeFalsy();
  await act(async () => button("匯出").props.onClick());
  expect(alert).toHaveBeenLastCalledWith("comming soon");
  expect(byLabel("金額內容").props.readOnly).toBe(true);
  expect(button("新增欄位")).toBeUndefined();
  await change("金額內容", "999");
  expect(byLabel("金額內容").props.value).toBe("100");
  await act(async () => button("編輯").props.onClick());
  expect(byLabel("金額內容").props.readOnly).toBe(false);
  expect(button("確認結果").props.disabled).toBe(true);
  await change("欄位 1 名稱", "總金額");
  await change("總金額內容", "200");
  await act(async () => byLabel("刪除欄位 2").props.onClick());
  await act(async () => button("新增欄位").props.onClick());
  expect(button("完成編輯").props.disabled).toBe(true);
  await change("欄位 2 名稱", "總金額");
  expect(renderer.root.findByProps({ role: "alert" }).children.join("")).toContain("重複");
  await change("欄位 2 名稱", "備註");
  await change("備註內容", "已核對");
  await act(async () => button("完成編輯").props.onClick());
  expect(byLabel("總金額內容").props.readOnly).toBe(true);
  expect(button("匯出").props.disabled).toBeFalsy();
  await act(async () => button("確認結果").props.onClick());
  await act(async () => button("匯出").props.onClick());
  expect(alert).toHaveBeenLastCalledWith("comming soon");
  await act(async () => button("編輯").props.onClick());
  expect(button("匯出").props.disabled).toBeFalsy();
});

it("辨識中及新結果會回到唯讀，辨識原文也須先編輯才能修改", async () => {
  await act(async () => { renderer = create(<Harness result={{ ...result, structured: false, raw: "原文" }} />); });
  const raw = () => renderer.root.findByProps({ rows: 8 });
  expect(raw().props.readOnly).toBe(true);
  await act(async () => button("編輯").props.onClick());
  expect(raw().props.readOnly).toBe(false);
  await act(async () => renderer.update(<Harness isExtracting />));
  expect(button("編輯").props.disabled).toBe(true);
  await act(async () => renderer.update(<Harness result={{ ...result, fields: [{ name: "金額", value: "300" }] }} />));
  expect(byLabel("金額內容").props.readOnly).toBe(true);
  expect(byLabel("金額內容").props.value).toBe("300");
});
