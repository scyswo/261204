import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { InteractionRequiredAuthError } from "@azure/msal-browser";
import { msalInstance, getApiAccessToken } from "./msalInstance.js";
import { getUsers, updateTestPermission } from "../api/user.js";

vi.mock("./msalConfig.js", () => ({ msalConfig: {}, apiRequest: { scopes: ["api-test"] } }));
vi.mock("@azure/msal-browser", () => ({
  EventType: {},
  InteractionRequiredAuthError: class extends Error {},
  PublicClientApplication: class {
    getActiveAccount = vi.fn(() => ({ homeAccountId: "account-id" }));
    acquireTokenSilent = vi.fn();
    acquireTokenRedirect = vi.fn();
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

it("帳號清單和權限儲存在需要重新登入時不會整頁導轉或送出無 Token 的請求", async () => {
  msalInstance.acquireTokenSilent.mockRejectedValue(new InteractionRequiredAuthError("interaction required"));
  await expect(getUsers()).rejects.toThrow("登入狀態需要重新驗證");
  await expect(updateTestPermission("user-oid", true)).rejects.toThrow("登入狀態需要重新驗證");
  expect(msalInstance.acquireTokenRedirect).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

it("有效 Token 時正常送出測試權限更新", async () => {
  msalInstance.acquireTokenSilent.mockResolvedValue({ accessToken: "test-token" });
  fetch.mockResolvedValue({ ok: true, json: async () => ({ oid: "user-oid", can_manage_tests: true }) });
  const result = await updateTestPermission("user-oid", true);
  expect(result.can_manage_tests).toBe(true);
  expect(fetch).toHaveBeenCalledWith("/api/v1/users/user-oid/test-permission", expect.objectContaining({
    method: "PATCH",
    headers: expect.objectContaining({ Authorization: "Bearer test-token" }),
    body: JSON.stringify({ can_manage_tests: true }),
  }));
});

it("其他既有流程仍保留必要的登入導轉", async () => {
  msalInstance.acquireTokenSilent.mockRejectedValue(new InteractionRequiredAuthError("interaction required"));
  await getApiAccessToken();
  expect(msalInstance.acquireTokenRedirect).toHaveBeenCalledTimes(1);
});
