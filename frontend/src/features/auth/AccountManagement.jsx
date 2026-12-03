import { useEffect, useRef, useState } from "react";
import { getUsers, updateTestPermission } from "../../api/user.js";
import Icon from "../../components/Icon.jsx";

export default function AccountManagement({ currentUserOid, onClose, onPermissionChanged }) {
  const dialog = useRef(null);
  const mounted = useRef(false);
  const [users, setUsers] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(null);
  const savingRef = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    mounted.current = true;
    const previousFocus = document.activeElement;
    const element = dialog.current;
    element.showModal();
    return () => {
      mounted.current = false;
      element.close();
      previousFocus?.focus();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    getUsers().then(
      (result) => { if (!cancelled) setUsers(result); },
      (failure) => { if (!cancelled) setError(failure.message); },
    ).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [attempt]);

  async function togglePermission(user) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(user.oid);
    setError("");
    setNotice("");
    try {
      const updated = await updateTestPermission(user.oid, !user.can_manage_tests);
      if (!mounted.current) return;
      setUsers((previous) => previous.map((item) => item.oid === updated.oid ? updated : item));
      setNotice(`已${updated.can_manage_tests ? "開啟" : "關閉"} ${updated.name || updated.email || updated.oid} 的測試權限。`);
      if (updated.oid.toLowerCase() === currentUserOid?.toLowerCase()) onPermissionChanged(updated);
    } catch (failure) {
      if (mounted.current) setError(failure.message);
    } finally {
      savingRef.current = false;
      if (mounted.current) setSaving(null);
    }
  }

  const search = query.trim().toLocaleLowerCase();
  const filtered = users.filter((user) => [user.name, user.email, user.oid].some((value) => value?.toLocaleLowerCase().includes(search)));

  return (
    <dialog ref={dialog} className="account-management" aria-labelledby="account-management-title"
      onCancel={(event) => { event.preventDefault(); if (!savingRef.current) onClose(); }}>
      <div className="field-modal-header">
        <h3 id="account-management-title">帳號管理</h3>
        <button type="button" className="icon-button" aria-label="關閉帳號管理" disabled={Boolean(saving)} onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>
      <div className="account-management-body">
        <p>管理已登入使用者的測試權限。變更會立即儲存。</p>
        <label className="account-search">搜尋帳號
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="姓名或 Email" />
        </label>
        {loading && <p role="status">正在載入帳號…</p>}
        {error && <div role="alert" className="preset-save-status is-error">{error}
          <button type="button" className="btn btn-secondary" disabled={loading || Boolean(saving)} onClick={() => setAttempt((value) => value + 1)}>重新載入</button>
        </div>}
        {notice && <p role="status">{notice}</p>}
        {!loading && !error && filtered.length === 0 && <p>{users.length ? "找不到符合的帳號。" : "尚無已登入的帳號。"}</p>}
        {!loading && filtered.length > 0 && <div className="account-table-scroll">
          <table className="account-table">
            <thead><tr><th scope="col">使用者</th><th scope="col">身分</th><th scope="col">測試權限</th></tr></thead>
            <tbody>{filtered.map((user) => <tr key={user.oid}>
              <td><strong>{user.name || "未提供姓名"}{user.oid === currentUserOid ? "（本人）" : ""}</strong><span>{user.email || user.oid}</span></td>
              <td>{user.admin_account ? "管理員" : "一般使用者"}</td>
              <td><label className="account-permission-toggle">
                <input type="checkbox" checked={user.can_manage_tests} disabled={Boolean(saving)}
                  onChange={() => togglePermission(user)} aria-label={`${user.name || user.email || user.oid}的測試權限`} />
                {saving === user.oid ? "儲存中…" : user.can_manage_tests ? "已開啟" : "未開啟"}
              </label></td>
            </tr>)}</tbody>
          </table>
        </div>}
      </div>
      <div className="field-modal-footer"><button type="button" className="btn btn-secondary" disabled={Boolean(saving)} onClick={onClose}>關閉</button></div>
    </dialog>
  );
}
