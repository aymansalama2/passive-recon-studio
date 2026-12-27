const NAV_ITEMS = [
  ["overview", "⌁", "Vue d’ensemble"],
  ["launch", "◎", "Analyser une URL"],
  ["methods", "≡", "Méthodes"],
  ["technology-map", "◫", "Carte techno"],
  ["surface", "⌘", "Surface"],
  ["security", "◉", "Posture"],
  ["evidence", "▤", "Preuves"],
];

export default function Sidebar({ activeSection, onSelect }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <span />
          <span />
          <span />
        </div>
        <div>
          <div className="brand-name">BLACKTRACER</div>
          <div className="brand-subtitle">Technology Map Studio</div>
        </div>
      </div>

      <nav className="main-nav" aria-label="Navigation principale">
        {NAV_ITEMS.map(([id, icon, label]) => (
          <a
            className={`nav-item ${activeSection === id ? "active" : ""}`}
            href={`#${id}`}
            key={id}
            aria-current={activeSection === id ? "page" : undefined}
            onClick={(event) => {
              event.preventDefault();
              onSelect?.(id);
            }}
          >
            <span className="nav-icon">{icon}</span>
            {label}
          </a>
        ))}
      </nav>

      <div className="sidebar-note">
        <div className="note-pulse" />
        <div>
          <strong>Mode autorisé</strong>
          <p>Collecte publique, lecture seule et traçable.</p>
        </div>
      </div>

      <div className="sidebar-footer">
        <span className="status-dot" />
        <span>Local · v2.3.0</span>
      </div>
    </aside>
  );
}
