import Icon from "./Icon.jsx";
export default function EmptyState({ icon, title, children, loading = false }) {
  return (
    <div className="empty-state" role={loading ? "status" : undefined}>
      <div className="empty-state-icon">
        {loading ? (
          <span className="spinner" />
        ) : (
          <Icon name={icon} size={28} />
        )}
      </div>
      <h3>{title}</h3>
      <div className="empty-state-description">{children}</div>
    </div>
  );
}
