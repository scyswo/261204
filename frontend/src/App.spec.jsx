import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import App from "./App.jsx";
import Workspace from "./layout/Workspace.jsx";
import Fields from "./features/fields/index.jsx";
import DocumentWorkspace from "./features/document/DocumentWorkspace.jsx";
import { uploadDocument, createExtraction } from "./api/documents.js";

vi.mock("@azure/msal-react", () => ({
  useIsAuthenticated: () => true,
  useMsal: () => ({ instance: {
    getActiveAccount: () => ({ homeAccountId: "test-account", name: "Test user" }),
    getAllAccounts: () => [],
  } }),
}));
vi.mock("./auth/msalConfig.js", () => ({ loginRequest: {} }));
vi.mock("./features/auth/useUserProfile.js", () => ({ default: () => ({ canManageAccounts: false }) }));
vi.mock("./features/auth/LoginPage.jsx", () => ({ default: () => null }));
vi.mock("./features/auth/AccountManagement.jsx", () => ({ default: () => null }));
vi.mock("./components/AIChatButton.jsx", () => ({ default: () => null }));
vi.mock("./features/fields/index.jsx", () => ({ default: () => <div>Field settings</div> }));
vi.mock("./features/document/DocumentWorkspace.jsx", () => ({ default: () => <div>Document preview</div> }));
vi.mock("./api/documents.js", () => ({ uploadDocument: vi.fn(), createExtraction: vi.fn() }));

let renderer;
const workspace = () => renderer.root.findByType(Workspace).props;
const document = () => renderer.root.findByType(DocumentWorkspace).props;
const button = (text) => renderer.root.findAllByType("button").find((node) => node.children.includes(text));

beforeEach(() => vi.resetAllMocks());
afterEach(async () => { if (renderer) await act(async () => renderer.unmount()); });

it.each(["success", "failure"])("keeps settings locked after extraction %s until reupload", async (outcome) => {
  let resolve;
  let reject;
  uploadDocument.mockResolvedValue({ document_id: "document-1" });
  createExtraction.mockReturnValue(new Promise((done, fail) => { resolve = done; reject = fail; }));
  await act(async () => { renderer = create(<MemoryRouter initialEntries={["/invoice_recognition"]}><App /></MemoryRouter>); });
  expect(renderer.root.findAllByType(Fields)).toHaveLength(1);
  expect(document().file).toBeNull();
  expect(renderer.root.findByProps({ "aria-label": "辨識欄位工具列" }).props.disabled).toBe(false);
  await act(async () => renderer.root.findByType(Fields).props.onFieldsChange(["Amount"]));
  expect(workspace().selectedFields).toEqual(["Amount"]);
  const file = { name: "invoice.pdf" };
  await act(async () => {
    document().onFileSelected(file);
  });
  expect(workspace().selectedFields).toEqual(["Amount"]);
  expect(button("重新上傳")).toBeTruthy();
  expect(renderer.root.findByProps({ className: "header-right" }).findAllByType("button")).toContain(button("重新上傳"));
  let pending;
  await act(async () => { pending = document().onExtract(); });
  expect(renderer.root.findAllByType(Fields)).toHaveLength(0);
  expect(document().uploadLocked).toBe(true);
  expect(button("重新上傳").props.disabled).toBe(true);
  await act(async () => {
    button("重新上傳").props.onClick();
    workspace().onFieldsChange(["Changed"]);
    document().onFileSelected({ name: "other.pdf" });
  });
  expect(workspace().selectedFields).toEqual(["Amount"]);
  expect(document().file).toBe(file);
  expect(createExtraction).toHaveBeenCalledWith({ documentId: "document-1", fields: ["Amount"] });
  await act(async () => {
    if (outcome === "success") resolve({ fields: { Amount: "100" }, response_id: "response-1" });
    else reject(new Error("Unavailable"));
    await pending;
  });
  expect(renderer.root.findAllByType(Fields)).toHaveLength(0);
  expect(button("重新上傳").props.disabled).toBe(false);
  await act(async () => workspace().onClearResult());
  expect(renderer.root.findAllByType(Fields)).toHaveLength(0);
  await act(async () => button("重新上傳").props.onClick());
  expect(renderer.root.findAllByType(Fields)).toHaveLength(1);
  expect(document().file).toBeNull();
  expect(document().uploadLocked).toBe(false);
  expect(workspace().selectedFields).toEqual([]);
  expect(workspace().extractResult).toBeNull();
  expect(workspace().extractMessage).toBe("");
});
