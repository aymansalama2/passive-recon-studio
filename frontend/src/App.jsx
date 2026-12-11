import { useEffect, useState } from "react";
import Sidebar from "./components/Sidebar";
import Hero from "./components/Hero";
import ScanPanel from "./components/ScanPanel";
import ActiveScanPanel from "./components/ActiveScanPanel";
import SourcePanel from "./components/SourcePanel";
import RunStatus from "./components/RunStatus";
import MetricGrid from "./components/MetricGrid";
import SummaryPanels from "./components/SummaryPanels";
import TechnologyMap from "./components/TechnologyMap";
import SurfacePanel from "./components/SurfacePanel";
import SecurityPanel from "./components/SecurityPanel";
import EvidencePanel from "./components/EvidencePanel";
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

export default function App() {
  const [config, setConfig] = useState({ technology_sensors: [] });
  const [form, setForm] = useState(INITIAL_FORM);
  const [report, setReport] = useState(null);
  const [activeReport, setActiveReport] = useState(null);
  const [selectedTarget, setSelectedTarget] = useState(null);
  const [message, setMessage] = useState({ text: "", error: false });
  const [activeSection, setActiveSection] = useState("overview");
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
    if (!activeReport?.job_id || !isRunning(activeReport.status)) return undefined;
    const poll = window.setInterval(async () => {
      try {
        setActiveReport(await api(`/api/active/jobs/${activeReport.job_id}`));
      } catch (error) {
        setMessage({ text: error.message, error: true });
        window.clearInterval(poll);
      }
    }, 700);
    return () => window.clearInterval(poll);
  }, [activeReport?.job_id, activeReport?.status]);

  useEffect(() => {
    const sections = [
      "overview",
      "launch",
      "active-scan",
      "technology-map",
      "surface",
      "security",
      "evidence",
    ]
      .map((id) => ({ id, element: document.getElementById(id) }))
      .filter((item) => item.element);
    const update = () => {
      const marker = window.scrollY + 150;
      const current = sections.reduce(
        (result, item) => (item.element.offsetTop <= marker ? item.id : result),
        sections[0]?.id || "overview",
      );
      setActiveSection(current);
    };
    window.addEventListener("scroll", update, { passive: true });
    update();
    const cards = document.querySelectorAll(".spotlight-card");
    const pointerMove = (event) => {
      const card = event.currentTarget;
      const bounds = card.getBoundingClientRect();
      card.style.setProperty("--spot-x", `${event.clientX - bounds.left}px`);
      card.style.setProperty("--spot-y", `${event.clientY - bounds.top}px`);
    };
    cards.forEach((card) => card.addEventListener("pointermove", pointerMove));
    return () => {
      window.removeEventListener("scroll", update);
      cards.forEach((card) =>
        card.removeEventListener("pointermove", pointerMove),
      );
    };
  }, [report]);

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
      document
        .getElementById("metrics")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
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
      document
        .getElementById("run-status")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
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

  async function handleActiveSubmit(activeForm) {
    const next = await api(
      "/api/active/jobs",
      jsonPost({
        target: activeForm.target.trim(),
        profile: activeForm.profile,
        ports: activeForm.ports.trim(),
        authorized: true,
        lab_ack: true,
      }),
    );
    setActiveReport(next);
    document
      .getElementById("active-scan")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function handleActiveCancel() {
    if (!activeReport?.job_id) return;
    try {
      await api(`/api/active/jobs/${activeReport.job_id}/cancel`, jsonPost({}));
    } catch (error) {
      setMessage({ text: error.message, error: true });
    }
  }

  return (
    <div className="app-shell min-h-screen bg-canvas text-text-primary">
      <Sidebar activeSection={activeSection} />
      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            <span>WORKSPACE</span>
            <i>/</i>
            <strong>PUBLIC SURFACE</strong>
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
        <Hero />
        <section className="workspace-grid" id="launch">
          <ScanPanel
            form={form}
            setForm={setForm}
            message={message}
            onSubmit={handleSubmit}
            onDemo={handleDemo}
          />
          <SourcePanel sensors={config.technology_sensors || []} />
        </section>
        <ActiveScanPanel
          config={config.active_scan || {}}
          report={activeReport}
          onSubmit={handleActiveSubmit}
          onCancel={handleActiveCancel}
        />
        <RunStatus report={report} onCancel={handleCancel} />
        <MetricGrid report={report} />
        <SummaryPanels report={report} selectedTarget={selectedTarget} />
        <TechnologyMap report={report} selectedTarget={selectedTarget} />
        <SurfacePanel
          report={report}
          selectedTarget={selectedTarget}
          onSelectTarget={(target) => {
            setSelectedTarget(target);
            document
              .getElementById("technology-map")
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
          filters={surfaceFilters}
          setFilters={setSurfaceFilters}
        />
        <SecurityPanel report={report} selectedTarget={selectedTarget} />
        <EvidencePanel report={report} selectedTarget={selectedTarget} />
        <footer className="app-footer">
          <span>VIGILIS / TECHNOLOGY MAP STUDIO</span>
          <span>Lecture publique · usage défensif · 2026</span>
        </footer>
      </main>
    </div>
  );
}
