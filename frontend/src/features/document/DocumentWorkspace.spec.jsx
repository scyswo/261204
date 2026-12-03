import { useState } from "react";
import { act, create } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getDocument } from "pdfjs-dist";
import DocumentWorkspace from "./DocumentWorkspace.jsx";

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: vi.fn(),
}));

let renderer;
let tasks;
let onExtract;

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function Harness() {
  const [file, setFile] = useState(null);
  return <DocumentWorkspace file={file} onFileSelected={setFile}
    selectedFields={["invoice"]} message="" isExtracting={false}
    onExtract={onExtract} hasResult={false} />;
}

beforeEach(() => {
  tasks = [];
  onExtract = vi.fn();
  vi.stubGlobal("window", { addEventListener: vi.fn(), removeEventListener: vi.fn(), devicePixelRatio: 1 });
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    disconnect() {}
  });
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:image");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  getDocument.mockImplementation(() => {
    // pdfjs-dist 6 exposes destroy on the loading task, not on the document.
    const task = { promise: Promise.resolve({ numPages: 1 }), destroy: vi.fn().mockResolvedValue() };
    tasks.push(task);
    return task;
  });
});

afterEach(async () => {
  if (renderer) await act(async () => renderer.unmount());
  renderer = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  getDocument.mockReset();
});

async function mount() {
  await act(async () => { renderer = create(<Harness />); });
}

async function select(name) {
  const file = { name, type: name.endsWith(".pdf") ? "application/pdf" : "image/png",
    arrayBuffer: async () => new ArrayBuffer(8) };
  const target = { files: [file], value: name };
  await act(async () => renderer.root.findByType("input").props.onChange({ target }));
  expect(target.value).toBe("");
}

it.each(["second.pdf", "image.png", "first.pdf"])("replaces a loaded PDF with %s before extraction", async (next) => {
  await mount();
  await select("first.pdf");
  expect(renderer.root.findAllByType("canvas")).toHaveLength(1);
  await select(next);
  expect(renderer.root.findByProps({ className: "preview-file" }).children).toEqual([next]);
  expect(tasks[0].destroy).toHaveBeenCalledTimes(1);
  expect(renderer.root.findAllByType(next.endsWith(".pdf") ? "canvas" : "img")).toHaveLength(1);
  expect(onExtract).not.toHaveBeenCalled();
});

it("ignores a previous PDF that finishes loading after replacement", async () => {
  const pending = deferred();
  const destroy = vi.fn().mockResolvedValue();
  getDocument.mockImplementationOnce(() => ({ promise: pending.promise, destroy }));
  await mount();
  await select("first.pdf");
  await select("second.pdf");
  await act(async () => pending.resolve({ numPages: 7 }));
  expect(destroy).toHaveBeenCalledTimes(1);
  expect(renderer.root.findAllByType("canvas")).toHaveLength(1);
  expect(renderer.root.findByProps({ className: "preview-file" }).children).toEqual(["second.pdf"]);
});

it("keeps the current PDF when the file picker is cancelled", async () => {
  await mount();
  await select("first.pdf");
  await act(async () => renderer.root.findByType("input").props.onChange({ target: { files: [], value: "" } }));
  expect(tasks[0].destroy).not.toHaveBeenCalled();
  expect(renderer.root.findAllByType("canvas")).toHaveLength(1);
});
