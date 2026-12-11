const NAV_ITEMS = [
  ["overview", "⌁", "Vue d’ensemble"],
  ["launch", "◎", "Analyser une URL"],
  ["active-scan", "⚡", "Lab actif"],
  ["technology-map", "◫", "Carte techno"],
  ["surface", "⌘", "Surface"],
  ["security", "◉", "Posture"],
  ["evidence", "▤", "Preuves"],
];

export default function Sidebar({ activeSection }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <span />
          <span />
          <span />
        </div>
        <div>
          <div className="brand-name">VIGILIS</div>
          <div className="brand-subtitle">Technology Map Studio</div>
        </div>
      </div>

      <nav className="main-nav" aria-label="Navigation principale">
        {NAV_ITEMS.map(([id, icon, label]) => (
          <a
            className={`nav-item ${activeSection === id ? "active" : ""}`}
            href={`#${id}`}
            key={id}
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
          <p>Passif par défaut · lab actif explicitement borné.</p>
        </div>
      </div>

      <div className="sidebar-footer">
        <span className="status-dot" />
        <span>Local · v2.4.0</span>
      </div>
    </aside>
  );
}
