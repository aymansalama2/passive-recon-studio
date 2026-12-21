from __future__ import annotations

import json
import mimetypes
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

from recon.engine import JobManager
from recon.fuzzing import MAX_CASES, run_safe_content_fuzzing
from recon.report import csv_bytes, html_bytes, json_bytes
from recon.safety import TargetError
from recon.sources import SOURCE_SPECS
from recon.tech_engine import TECH_SENSOR_CATALOG, TechnologyJobManager
from recon.tech_report import csv_bytes as tech_csv_bytes
from recon.tech_report import html_bytes as tech_html_bytes
from recon.tech_report import json_bytes as tech_json_bytes


ROOT = Path(__file__).resolve().parent
STATIC_DIR = ROOT / "static"
FRONTEND_DIST = STATIC_DIR / "dist"
MANAGER = JobManager()
TECH_MANAGER = TechnologyJobManager()


class ReconHandler(BaseHTTPRequestHandler):
    server_version = "VigilisTechnologyMap/1.1"

    def log_message(self, format: str, *args: object) -> None:
        print(f"[{self.log_date_time_string()}] {format % args}")

    def _send(self, payload: bytes, *, content_type: str, status: int = 200, download: str = "") -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'")
        if download:
            self.send_header("Content-Disposition", f'attachment; filename="{download}"')
        self.end_headers()
        self.wfile.write(payload)

    def _json(self, payload: object, *, status: int = 200) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self._send(body, content_type="application/json; charset=utf-8", status=status)

    def _error(self, message: str, status: int = 400) -> None:
        self._json({"error": message}, status=status)

    def _body_json(self) -> dict:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            raise ValueError("Taille de requête invalide.")
        if length > 64_000:
            raise ValueError("Requête trop volumineuse.")
        raw = self.rfile.read(length)
        if not raw:
            return {}
        payload = json.loads(raw.decode("utf-8"))
        if not isinstance(payload, dict):
            raise ValueError("Le corps JSON doit être un objet.")
        return payload

    def do_GET(self) -> None:  # noqa: N802
        parsed = urlsplit(self.path)
        path = unquote(parsed.path)
        if path == "/":
            frontend_index = FRONTEND_DIST / "index.html"
            return self._serve_file(frontend_index if frontend_index.is_file() else STATIC_DIR / "index.html", "text/html; charset=utf-8")
        if path == "/.well-known/appspecific/com.chrome.devtools.json":
            return self._json({})
        if path.startswith("/static/"):
            relative = path.removeprefix("/static/")
            candidate = (STATIC_DIR / relative).resolve()
            if STATIC_DIR not in candidate.parents:
                return self._error("Ressource refusée.", 403)
            if not candidate.is_file():
                return self._error("Ressource introuvable.", 404)
            content_type = mimetypes.guess_type(candidate.name)[0] or "application/octet-stream"
            if content_type.startswith("text/") or content_type in {"application/javascript", "application/json"}:
                content_type += "; charset=utf-8"
            return self._serve_file(candidate, content_type)
        if path.startswith("/assets/"):
            relative = path.removeprefix("/assets/")
            candidate = (FRONTEND_DIST / "assets" / relative).resolve()
            if FRONTEND_DIST not in candidate.parents:
                return self._error("Ressource refusée.", 403)
            if not candidate.is_file():
                return self._error("Ressource introuvable.", 404)
            content_type = mimetypes.guess_type(candidate.name)[0] or "application/octet-stream"
            if content_type.startswith("text/") or content_type in {"application/javascript", "application/json"}:
                content_type += "; charset=utf-8"
            return self._serve_file(candidate, content_type)
        if path == "/api/config":
            return self._json(
                {
                    "app": "Vigilis Technology Map",
                    "version": "2.3.0",
                    "technology_sensors": TECH_SENSOR_CATALOG,
                    "fuzzing": {
                        "enabled": True,
                        "max_cases": MAX_CASES,
                        "method": "GET uniquement",
                        "description": "Découverte bornée de chemins publics, sans identifiants ni payloads d’injection.",
                    },
                    "sources": [
                        {
                            "id": spec.source_id,
                            "name": spec.name,
                            "method": spec.method,
                            "description": spec.description,
                            "optional": spec.optional,
                            "requires_key": spec.requires_key,
                            "configured": bool(spec.requires_key and os.getenv(spec.requires_key, "").strip()),
                        }
                        for spec in SOURCE_SPECS
                    ],
                }
            )
        if path == "/api/technology/demo":
            return self._json(TECH_MANAGER.demo().as_dict())
        if path.startswith("/api/technology/jobs/"):
            return self._serve_technology_route(path)
        if path == "/api/demo":
            return self._json(MANAGER.demo().as_dict())
        if path.startswith("/api/jobs/"):
            return self._serve_job_route(path)
        self._error("Route introuvable.", 404)

    def do_POST(self) -> None:  # noqa: N802
        parsed = urlsplit(self.path)
        path = unquote(parsed.path)
        if path == "/api/jobs":
            try:
                payload = self._body_json()
                report = MANAGER.create(
                    str(payload.get("target", "")),
                    authorized=bool(payload.get("authorized", False)),
                    include_public_dns=bool(payload.get("include_public_dns", False)),
                )
            except TargetError as exc:
                return self._error(str(exc), 422)
            except (ValueError, json.JSONDecodeError) as exc:
                return self._error(str(exc), 400)
            return self._json(report.as_dict(), status=202)
        if path == "/api/fuzzing":
            try:
                payload = self._body_json()
                if payload.get("authorized") is not True:
                    raise TargetError("Confirmez votre autorisation avant de lancer le fuzzing.")
                requested_paths = payload.get("paths")
                if requested_paths is not None and not isinstance(requested_paths, list):
                    raise ValueError("La liste paths doit être un tableau.")
                result = run_safe_content_fuzzing(str(payload.get("url", "")), requested_paths)
            except TargetError as exc:
                return self._error(str(exc), 422)
            except (ValueError, json.JSONDecodeError) as exc:
                return self._error(str(exc), 400)
            return self._json(result, status=200)
        if path == "/api/technology/jobs":
            try:
                payload = self._body_json()
                report = TECH_MANAGER.create(
                    str(payload.get("url", "")),
                    authorized=bool(payload.get("authorized", False)),
                    include_assets=bool(payload.get("include_assets", True)),
                    include_subdomains=bool(payload.get("include_subdomains", True)),
                    include_dns=bool(payload.get("include_dns", True)),
                    include_public_artifacts=bool(payload.get("include_public_artifacts", True)),
                    subdomain_limit=int(payload.get("subdomain_limit", 12)),
                )
            except TargetError as exc:
                return self._error(str(exc), 422)
            except (ValueError, json.JSONDecodeError) as exc:
                return self._error(str(exc), 400)
            return self._json(report.as_dict(), status=202)
        if path == "/api/technology/demo":
            return self._json(TECH_MANAGER.demo().as_dict(), status=201)
        if path.startswith("/api/technology/jobs/") and path.endswith("/cancel"):
            job_id = path.removeprefix("/api/technology/jobs/").removesuffix("/cancel").strip("/")
            if TECH_MANAGER.cancel(job_id):
                return self._json({"ok": True})
            return self._error("Cartographie introuvable ou déjà terminée.", 404)
        if path == "/api/demo":
            return self._json(MANAGER.demo().as_dict(), status=201)
        if path.startswith("/api/jobs/") and path.endswith("/cancel"):
            job_id = path.removeprefix("/api/jobs/").removesuffix("/cancel").strip("/")
            if MANAGER.cancel(job_id):
                return self._json({"ok": True})
            return self._error("Job introuvable ou déjà terminé.", 404)
        self._error("Route introuvable.", 404)

    def _serve_job_route(self, path: str) -> None:
        tail = path.removeprefix("/api/jobs/").strip("/")
        parts = tail.split("/")
        job_id = parts[0] if parts else ""
        report = MANAGER.get(job_id)
        if not report:
            return self._error("Analyse introuvable.", 404)
        if len(parts) == 1:
            return self._json(report.as_dict())
        if len(parts) == 2 and parts[1] in {"export.json", "export.html", "export.csv"}:
            suffix = parts[1].split(".")[-1]
            target = report.target.replace(".", "-")
            if suffix == "json":
                return self._send(json_bytes(report), content_type="application/json; charset=utf-8", download=f"rapport-{target}.json")
            if suffix == "csv":
                return self._send(csv_bytes(report), content_type="text/csv; charset=utf-8", download=f"preuves-{target}.csv")
            return self._send(html_bytes(report), content_type="text/html; charset=utf-8", download=f"rapport-{target}.html")
        self._error("Route introuvable.", 404)

    def _serve_technology_route(self, path: str) -> None:
        tail = path.removeprefix("/api/technology/jobs/").strip("/")
        parts = tail.split("/")
        job_id = parts[0] if parts else ""
        report = TECH_MANAGER.get(job_id)
        if not report:
            return self._error("Cartographie introuvable.", 404)
        if len(parts) == 1:
            return self._json(report.as_dict())
        if len(parts) == 2 and parts[1] in {"export.json", "export.html", "export.csv"}:
            suffix = parts[1].split(".")[-1]
            target = report.target_host.replace(".", "-")
            if suffix == "json":
                return self._send(tech_json_bytes(report), content_type="application/json; charset=utf-8", download=f"carte-technologique-{target}.json")
            if suffix == "csv":
                return self._send(tech_csv_bytes(report), content_type="text/csv; charset=utf-8", download=f"technologies-{target}.csv")
            return self._send(tech_html_bytes(report), content_type="text/html; charset=utf-8", download=f"carte-technologique-{target}.html")
        self._error("Route introuvable.", 404)

    def _serve_file(self, path: Path, content_type: str) -> None:
        try:
            payload = path.read_bytes()
        except OSError:
            return self._error("Fichier introuvable.", 404)
        self._send(payload, content_type=content_type)


def main() -> None:
    host = os.getenv("PASSIVE_RECON_HOST", "127.0.0.1")
    try:
        port = int(os.getenv("PASSIVE_RECON_PORT", "8765"))
    except ValueError:
        port = 8765
    server = ThreadingHTTPServer((host, port), ReconHandler)
    print(f"Vigilis Technology Map Studio disponible sur http://{host}:{port}")
    print("Mode: cartographie publique contrôlée; l'autorisation de l'URL est obligatoire.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("Arrêt demandé.")
    finally:
        server.shutdown()
        server.server_close()
        MANAGER.shutdown()
        TECH_MANAGER.shutdown()


if __name__ == "__main__":
    main()
