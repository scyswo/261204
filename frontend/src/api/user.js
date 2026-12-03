import { requestJson } from "./client.js";

export function getUserProfile() {
  return requestJson("/api/v1/user");
}

export function getUsers() {
  return requestJson("/api/v1/users", {}, { allowRedirect: false });
}

export function updateTestPermission(oid, canManageTests) {
  return requestJson(`/api/v1/users/${encodeURIComponent(oid)}/test-permission`, {
    method: "PATCH",
    body: JSON.stringify({ can_manage_tests: canManageTests }),
  }, { allowRedirect: false });
}
