export default function PanelHeader({
  kicker,
  title,
  note,
  badge,
  actions,
  compact = false,
}) {
  return (
    <div className={`panel-heading ${compact ? "compact" : ""}`}>
      <div>
        <span className="section-kicker">{kicker}</span>
        <h2>{title}</h2>
      </div>
      {actions || badge || note
        ? actions || (
            <span className={badge ? "panel-badge" : "map-note"}>
              {badge || note}
            </span>
          )
        : null}
    </div>
  );
}
