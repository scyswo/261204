import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import App from "./App.jsx";

vi.mock("@azure/msal-react", () => {
  const account = { homeAccountId: "same-account-id", name: "Admin" };
  return {
    useIsAuthenticated: () => true,
    useMsal: () => ({ instance: { getActiveAccount: () => account, getAllAccounts: () => [account] } }),
  };
});
vi.mock("./auth/msalInstance.js", () => ({ getApiAccessToken: vi.fn() }));
vi.mock("./auth/msalConfig.js", () => ({ loginRequest: {} }));
vi.mock("./api/user.js", () => {
  const user = { oid: "admin-oid", name: "Admin", admin_account: true, can_manage_tests: true };
  return { getUserProfile: async () => user, getUsers: async () => [user], updateTestPermission: vi.fn() };
});
vi.mock("./layout/Workspace.jsx", () => ({ default: () => null }));
vi.mock("./components/AIChatButton.jsx", () => ({ default: () => <div data-testid="ai-chat" /> }));

let renderer;
let errors;
beforeEach(() => {
  errors = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("document", { activeElement: { focus: vi.fn() } });
});
afterEach(async () => {
  if (renderer) await act(async () => renderer.unmount());
  renderer = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function openManagement() {
  const button = renderer.root.findAllByType("button").find((node) => node.children.includes("帳號管理"));
  await act(async () => button.props.onClick({ currentTarget: { closest: () => ({ open: true }) } }));
  expect(renderer.root.findAllByType("dialog")).toHaveLength(1);
}

it.each(["cross", "button", "escape"])("完整工作區：%s 能關閉帳號管理並再次開啟，AI 助手保留", async (action) => {
  await act(async () => {
    renderer = create(<MemoryRouter initialEntries={["/invoice_recognition"]}><App /></MemoryRouter>, {
      createNodeMock: (element) => element.type === "dialog" ? { showModal: vi.fn(), close: vi.fn() } : null,
    });
  });
  // 使用真正的 App、Header 和 AccountManagement，涵蓋兄弟元件 key 衝突。
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await openManagement();
    await act(async () => {
      const dialog = renderer.root.findByType("dialog");
      if (action === "cross") dialog.findByProps({ "aria-label": "關閉帳號管理" }).props.onClick();
      else if (action === "button") dialog.findAllByType("button").find((node) => node.children.includes("關閉")).props.onClick();
      else dialog.props.onCancel({ preventDefault: vi.fn() });
    });
    expect(renderer.root.findAllByType("dialog")).toHaveLength(0);
    expect(renderer.root.findAllByProps({ "data-testid": "ai-chat" })).toHaveLength(1);
  }
  expect(errors.mock.calls.some((call) => String(call[0]).includes("same key"))).toBe(false);
});
