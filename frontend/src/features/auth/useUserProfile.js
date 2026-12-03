import { useEffect, useState } from "react";
import { getUserProfile } from "../../api/user.js";

export default function useUserProfile(accountId) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    if (accountId) {
      getUserProfile().then(
        (profile) => !cancelled && setResult({ accountId, profile }),
        (error) => !cancelled && setResult({ accountId, error: error.message }),
      );
    }
    return () => { cancelled = true; };
  }, [accountId, attempt]);
  const current = result?.accountId === accountId ? result : null;
  return {
    canManageTests: current?.profile?.can_manage_tests === true,
    canManageAccounts: current?.profile?.admin_account === true,
    oid: current?.profile?.oid,
    error: current?.error,
    loading: Boolean(accountId) && !current,
    retry: () => setAttempt((value) => value + 1),
    // 儲存 API 已回傳完整權限，不再額外讀取而中斷管理視窗。
    updateProfile: (profile) => setResult((previous) => {
      if (previous?.accountId !== accountId ||
          previous.profile?.oid?.toLowerCase() !== profile.oid?.toLowerCase()) return previous;
      return { accountId, profile };
    }),
  };
}
