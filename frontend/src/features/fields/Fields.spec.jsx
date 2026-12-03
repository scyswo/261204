import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, create } from "react-test-renderer";
import Fields from "./index.jsx";
import { requestJson } from "../../api/client.js";

vi.mock("../../api/client.js", () => ({ requestJson: vi.fn() }));

let renderer;
const systemPreset = {
  id: "db-system-id", name: "Database preset", fields: ["DB field"], is_system: true,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("localStorage", { getItem: () => "[]" });
});

afterEach(async () => {
  if (renderer) await act(async () => renderer.unmount());
  renderer = null;
  vi.unstubAllGlobals();
});

it("loads system presets from the API and applies their DB fields without management controls", async () => {
  let resolve;
  requestJson.mockReturnValue(new Promise((done) => { resolve = done; }));
  const onFieldsChange = vi.fn();
  await act(async () => {
    renderer = create(<Fields selectedFields={[]} onFieldsChange={onFieldsChange} />);
  });
  expect(renderer.root.findAllByType("option")[0].children.join("")).toContain("載入中");
  expect(requestJson).toHaveBeenCalledWith("/api/v1/field-presets", { signal: expect.any(AbortSignal) });
  await act(async () => resolve({ presets: [systemPreset, {
    id: "personal-id", name: "Personal DB preset", fields: ["private"], is_system: false,
  }] }));
  expect(renderer.root.findAllByType("option").map((option) => option.props.value))
    .toEqual(["", "db-system-id"]);
  await act(async () => renderer.root.findByType("select").props.onChange({ target: { value: "db-system-id" } }));
  expect(onFieldsChange).toHaveBeenCalledWith(["DB field"]);
  expect(renderer.root.findAll((node) => node.props.className === "preset-manage")).toHaveLength(0);
  expect(renderer.root.findAllByProps({ className: "field-chip-add" })).toHaveLength(0);
  await act(async () => renderer.root.findByType("select").props.onChange({ target: { value: "" } }));
  expect(renderer.root.findAllByProps({ className: "field-chip-add" })).toHaveLength(1);
});

it("shows a load error and retries without using hardcoded presets", async () => {
  requestJson.mockRejectedValueOnce(new Error("Unavailable"));
  await act(async () => {
    renderer = create(<Fields selectedFields={[]} onFieldsChange={vi.fn()} />);
  });
  expect(renderer.root.findByProps({ role: "alert" })).toBeTruthy();
  expect(renderer.root.findAllByType("option")).toHaveLength(1);
  requestJson.mockResolvedValueOnce({ presets: [systemPreset] });
  await act(async () => renderer.root.findByProps({ role: "alert" }).findByType("button").props.onClick());
  expect(renderer.root.findAllByProps({ role: "alert" })).toHaveLength(0);
  expect(renderer.root.findAllByType("option")).toHaveLength(2);
});

it("cancels pending requests on unmount", async () => {
  requestJson.mockReturnValue(new Promise(() => {}));
  await act(async () => {
    renderer = create(<Fields selectedFields={[]} onFieldsChange={vi.fn()} />);
  });
  const signal = requestJson.mock.calls[0][1].signal;
  await act(async () => renderer.unmount());
  renderer = null;
  expect(signal.aborted).toBe(true);
});
