import { afterEach, expect, it, vi } from "vitest";
import { act, create } from "react-test-renderer";
import ExtractActions from "./ExtractActions.jsx";

let renderer;
afterEach(async () => { if (renderer) await act(async () => renderer.unmount()); });

it("provides a hover and focus tooltip only when fields are missing", async () => {
  const props = {
    onReplace: vi.fn(), onExtract: vi.fn(), isExtracting: false,
    hasResult: false, canExtract: false, blockedReason: "請選擇欲解析欄位",
  };
  await act(async () => { renderer = create(<ExtractActions {...props} />); });
  const tooltip = renderer.root.findByProps({ role: "tooltip" });
  expect(tooltip.children.join("")).toBe("請選擇欲解析欄位");
  expect(renderer.root.findByProps({ className: "extract-button-hint" }).props.tabIndex).toBe(0);
  const button = renderer.root.findByProps({ className: "btn btn-primary extract-button" });
  expect(button.props.disabled).toBe(true);
  expect(button.props["aria-describedby"]).toBe(tooltip.props.id);
  await act(async () => renderer.update(<ExtractActions {...props} canExtract />));
  expect(renderer.root.findAllByProps({ role: "tooltip" })).toHaveLength(0);
  expect(renderer.root.findByProps({ className: "btn btn-primary extract-button" }).props.disabled).toBe(false);
  await act(async () => renderer.update(<ExtractActions {...props} isExtracting />));
  expect(renderer.root.findAllByProps({ role: "tooltip" })).toHaveLength(0);
});
