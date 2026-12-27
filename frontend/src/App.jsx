import { useEffect, useState } from "react";
import Sidebar from "./components/Sidebar";
import ScanPanel from "./components/ScanPanel";
import SourcePanel from "./components/SourcePanel";
import RunStatus from "./components/RunStatus";
import MetricGrid from "./components/MetricGrid";
import SummaryPanels from "./components/SummaryPanels";
import TechnologyMap from "./components/TechnologyMap";
import SurfacePanel from "./components/SurfacePanel";
import SecurityPanel from "./components/SecurityPanel";
import EvidencePanel from "./components/EvidencePanel";
import OverviewPanel from "./components/OverviewPanel";
import SectionLinks from "./components/SectionLinks";
import { api, jsonPost } from "./lib/api";
import { isRunning } from "./lib/labels";

const INITIAL_FORM = {
  url: "",
  includeAssets: true,
  includeSubdomains: true,
  includeDns: true,
  includePublicArtifacts: true,
  subdomainLimit: "50",
  authorized: false,
  submitting: false,
};

const SECTION_LABELS = {
  overview: "Vue d’ensemble",
  launch: "Analyser une URL",
  methods: "Méthodes",
  "technology-map": "Carte techno",
  surface: "Surface passive",
  security: "Posture défensive",
  evidence: "Preuves et références",
};

function sectionFromHash() {
  if (typeof window === "undefined") return "overview";
  const value = window.location.hash.replace(/^#/, "");
  return SECTION_LABELS[value] ? value : "overview";
}

export default function App() {
  const [config, setConfig] = useState({ technology_sensors: [] });
  const [form, setForm] = useState(INITIAL_FORM);
  const [report, setReport] = useState(null);
  const [selectedTarget, setSelectedTarget] = useState(null);
  const [message, setMessage] = useState({ text: "", error: false });
  const [activeSection, setActiveSection] = useState(sectionFromHash);
  const [surfaceFilters, setSurfaceFilters] = useState({
    relatedSearch: "",
    relatedRelation: "all",
  });

  useEffect(() => {
    api("/api/config")
      .then(setConfig)
      .catch(() =>
        setMessage({
          text: "Impossible de charger le catalogue des capteurs.",
          error: true,
        }),
      );
  }, []);

  useEffect(() => {
    if (!report?.job_id || !isRunning(report.status)) return undefined;
    const poll = window.setInterval(async () => {
      try {
        setReport(await api(`/api/technology/jobs/${report.job_id}`));
      } catch (error) {
        setMessage({ text: error.message, error: true });
        window.clearInterval(poll);
      }
    }, 1000);
    return () => window.clearInterval(poll);
  }, [report?.job_id, report?.status]);

  useEffect(() => {
    const updateFromHash = () => setActiveSection(sectionFromHash());
    window.addEventListener("hashchange", updateFromHash);
    const cards = document.querySelectorAll(".spotlight-card");
    const pointerMove = (event) => {
      const card = event.currentTarget;
      const bounds = card.getBoundingClientRect();
      card.style.setProperty("--spot-x", `${event.clientX - bounds.left}px`);
      card.style.setProperty("--spot-y", `${event.clientY - bounds.top}px`);
    };
    cards.forEach((card) => card.addEventListener("pointermove", pointerMove));
    return () => {
      window.removeEventListener("hashchange", updateFromHash);
      cards.forEach((card) =>
        card.removeEventListener("pointermove", pointerMove),
      );
    };
  }, [activeSection, report]);

  function selectSection(section) {
    const nextSection = SECTION_LABELS[section] ? section : "overview";
    setActiveSection(nextSection);
    if (window.location.hash !== `#${nextSection}`) {
      window.history.replaceState(null, "", `#${nextSection}`);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleDemo() {
    setMessage({ text: "Chargement de la démo locale…", error: false });
    try {
      const next = await api("/api/technology/demo");
      setReport(next);
      setSelectedTarget(null);
      setMessage({
        text: "Démo locale chargée — aucune URL réelle n’a été interrogée.",
        error: false,
      });
      selectSection("technology-map");
    } catch (error) {
      setMessage({ text: error.message, error: true });
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const url = form.url.trim();
    if (!url)
      return setMessage({ text: "Saisissez une URL publique.", error: true });
    if (!form.authorized)
      return setMessage({
        text: "Confirmez votre autorisation avant de lancer la cartographie.",
        error: true,
      });
    setForm((current) => ({ ...current, submitting: true }));
    setMessage({ text: "Préparation de la cartographie…", error: false });
    try {
      const next = await api(
        "/api/technology/jobs",
        jsonPost({
          url,
          authorized: true,
          include_assets: form.includeAssets,
          include_subdomains: form.includeSubdomains,
          include_dns: form.includeDns,
          include_public_artifacts: form.includePublicArtifacts,
          subdomain_limit: Number(form.subdomainLimit || 12),
        }),
      );
      setReport(next);
      setSelectedTarget(null);
      setMessage({
        text: "Cartographie lancée. Les capteurs travaillent source par source.",
        error: false,
      });
      selectSection("launch");
    } catch (error) {
      setMessage({ text: error.message, error: true });
    }
    setForm((current) => ({ ...current, submitting: false }));
  }

  async function handleCancel() {
    if (!report?.job_id) return;
    try {
      await api(`/api/technology/jobs/${report.job_id}/cancel`, jsonPost({}));
    } catch (error) {
      setMessage({ text: error.message, error: true });
    }
  }

  return (
    <div className="app-shell min-h-screen bg-canvas text-text-primary">
      <Sidebar activeSection={activeSection} onSelect={selectSection} />
      <main className={`main-content section-view section-view-${activeSection}`}>
        <header className="topbar">
          <div className="breadcrumb">
            <span>WORKSPACE</span>
            <i>/</i>
            <strong>{SECTION_LABELS[activeSection]}</strong>
          </div>
          <div className="topbar-actions">
            <span className="secure-label">
              <span className="tiny-lock">⌁</span> Données non persistées en
              ligne
            </span>
            <button className="avatar" aria-label="Profil local">
              AS
            </button>
          </div>
        </header>
        {activeSection === "overview" && (
          <OverviewPanel report={report} onDemo={handleDemo} onSelect={selectSection} />
        )}

        {activeSection === "launch" && (
          <section className="workspace-grid single-section" id="launch">
            <ScanPanel
              form={form}
              setForm={setForm}
              message={message}
              onSubmit={handleSubmit}
              onDemo={handleDemo}
            />
            <RunStatus report={report} onCancel={handleCancel} />
            <SectionLinks
              title="Après l’analyse"
              links={["methods", "technology-map", "surface"]}
              onSelect={selectSection}
            />
          </section>
        )}

        {activeSection === "methods" && (
          <section className="single-section" id="methods-view">
            <SourcePanel sensors={config.technology_sensors || []} />
            <SectionLinks
              title="Relier les méthodes aux résultats"
              links={["launch", "technology-map", "evidence"]}
              onSelect={selectSection}
            />
          </section>
        )}

        {activeSection === "technology-map" && (
          <section className="results-section" id="technology-results">
            <MetricGrid report={report} />
            <SummaryPanels report={report} selectedTarget={selectedTarget} />
            <TechnologyMap report={report} selectedTarget={selectedTarget} />
            <SectionLinks
              title="Explorer cette cartographie"
              links={["surface", "security", "evidence"]}
              onSelect={selectSection}
            />
          </section>
        )}

        {activeSection === "surface" && (
          <section className="single-section">
            <SurfacePanel
              report={report}
              selectedTarget={selectedTarget}
              onSelectTarget={(target) => {
                setSelectedTarget(target);
                selectSection("technology-map");
              }}
              filters={surfaceFilters}
              setFilters={setSurfaceFilters}
            />
            <SectionLinks
              title="Poursuivre l’analyse"
              links={["technology-map", "security", "evidence"]}
              onSelect={selectSection}
            />
          </section>
        )}

        {activeSection === "security" && (
          <section className="single-section">
            <SecurityPanel report={report} selectedTarget={selectedTarget} />
            <SectionLinks
              title="Relier la posture aux preuves"
              links={["surface", "evidence", "technology-map"]}
              onSelect={selectSection}
            />
          </section>
        )}

        {activeSection === "evidence" && (
          <section className="single-section">
            <EvidencePanel report={report} selectedTarget={selectedTarget} />
            <SectionLinks
              title="Revenir aux résultats"
              links={["technology-map", "security", "launch"]}
              onSelect={selectSection}
            />
          </section>
        )}
        <footer className="app-footer">
          <span>BLACKTRACER / TECHNOLOGY MAP STUDIO</span>
          <span>Lecture publique · usage défensif · 2026</span>
        </footer>
      </main>
    </div>
  );
}
