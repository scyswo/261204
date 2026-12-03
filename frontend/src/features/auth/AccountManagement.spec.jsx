import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, create } from "react-test-renderer";
import AccountManagement from "./AccountManagement.jsx";
import useUserProfile from "./useUserProfile.js";
import Header from "../../layout/Header.jsx";
import { getUserProfile, getUsers, updateTestPermission } from "../../api/user.js";

vi.mock("../../api/user.js", () => ({ getUserProfile: vi.fn(), getUsers: vi.fn(), updateTestPermission: vi.fn() }));
const admin = { oid: "ADMIN-OID", name: "Admin", email: "admin@example.com", admin_account: true, can_manage_tests: false };
const member = { oid: "member-oid", name: "Member", email: "member@example.com", admin_account: false, can_manage_tests: false };
let renderer;
let profile;
const close = vi.fn();

function Harness() {
  profile = useUserProfile("account-id");
  return <>
    <Header userName="Admin" testPermission={profile} onLogout={vi.fn()} onManageAccounts={vi.fn()} />
    {profile.canManageAccounts && <AccountManagement currentUserOid={profile.oid} onClose={close} onPermissionChanged={profile.updateProfile} />}
  </>;
}

async function render() {
  await act(async () => {
    renderer = create(<Harness />, { createNodeMock: (element) => element.type === "dialog" ? { showModal: vi.fn(), close: vi.fn() } : null });
  });
}
function checkboxes() { return renderer.root.findAllByProps({ type: "checkbox" }); }
function text() { return JSON.stringify(renderer.toJSON()); }

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("document", { activeElement: { focus: vi.fn() } });
  getUserProfile.mockResolvedValue({ ...admin });
  getUsers.mockResolvedValue([{ ...admin }, { ...member }]);
});
afterEach(async () => {
  if (renderer) await act(async () => renderer.unmount());
  renderer = null;
  vi.unstubAllGlobals();
});

describe("帳號管理測試權限", () => {
  it("勾選自己的權限後保留視窗與管理員身分，不再發出個人資料請求", async () => {
    await render();
    // 舊流程在儲存後重新讀取個人資料，若失敗就會關閉視窗。
    getUserProfile.mockRejectedValue(new Error("profile refresh failed"));
    updateTestPermission.mockResolvedValue({ ...admin, can_manage_tests: true });
    await act(async () => checkboxes()[0].props.onChange());
    expect(updateTestPermission).toHaveBeenCalledWith(admin.oid, true);
    expect(getUserProfile).toHaveBeenCalledTimes(1);
    expect(profile.canManageTests).toBe(true);
    expect(profile.canManageAccounts).toBe(true);
    expect(renderer.root.findAllByType("dialog")).toHaveLength(1);
    expect(checkboxes()[0].props.checked).toBe(true);
    expect(text()).toContain("已開啟 Admin 的測試權限。");
    expect(close).not.toHaveBeenCalled();
  });

  it("關閉自己的測試權限也不會關閉帳號管理", async () => {
    getUserProfile.mockResolvedValue({ ...admin, can_manage_tests: true });
    getUsers.mockResolvedValue([{ ...admin, can_manage_tests: true }]);
    updateTestPermission.mockResolvedValue({ ...admin, can_manage_tests: false });
    await render();
    await act(async () => checkboxes()[0].props.onChange());
    expect(profile.canManageTests).toBe(false);
    expect(profile.canManageAccounts).toBe(true);
    expect(renderer.root.findAllByType("dialog")).toHaveLength(1);
    expect(checkboxes()[0].props.checked).toBe(false);
  });

  it("修改其他使用者的權限不會改動自己的權限", async () => {
    updateTestPermission.mockResolvedValue({ ...member, can_manage_tests: true });
    await render();
    await act(async () => checkboxes()[1].props.onChange());
    expect(checkboxes()[1].props.checked).toBe(true);
    expect(profile.canManageTests).toBe(false);
    expect(profile.canManageAccounts).toBe(true);
    expect(getUserProfile).toHaveBeenCalledTimes(1);
    expect(close).not.toHaveBeenCalled();
  });

  it("儲存失敗顯示原因、保留原勾選值與視窗，允許重試", async () => {
    updateTestPermission.mockRejectedValue(new Error("登入狀態需要重新驗證"));
    await render();
    await act(async () => checkboxes()[0].props.onChange());
    expect(checkboxes()[0].props.checked).toBe(false);
    expect(checkboxes()[0].props.disabled).toBe(false);
    expect(text()).toContain("登入狀態需要重新驗證");
    expect(renderer.root.findAllByType("dialog")).toHaveLength(1);
    expect(close).not.toHaveBeenCalled();
  });

  it("儲存中顯示回饋並阻擋重複送出", async () => {
    let resolve;
    updateTestPermission.mockReturnValue(new Promise((done) => { resolve = done; }));
    await render();
    await act(async () => {
      checkboxes()[0].props.onChange();
      checkboxes()[0].props.onChange();
    });
    expect(updateTestPermission).toHaveBeenCalledTimes(1);
    expect(checkboxes()[0].props.disabled).toBe(true);
    expect(text()).toContain("儲存中…");
    await act(async () => resolve({ ...admin, can_manage_tests: true }));
    expect(checkboxes()[0].props.disabled).toBe(false);
    expect(checkboxes()[0].props.checked).toBe(true);
  });
});
