from __future__ import annotations

import re
import socket
import ssl
from dataclasses import dataclass
from datetime import datetime, timezone
from urllib.parse import urljoin, urlsplit

from .models import utc_now
from .technology import FetchedPage, TechnologyFetchError, fetch_page


SECURITY_HEADERS = (
    ("strict-transport-security", "HSTS", "medium", "Activer HSTS avec une durée adaptée après validation de tous les sous-domaines."),
    ("content-security-policy", "Content-Security-Policy", "low", "Définir une CSP restrictive et la déployer d'abord en mode Report-Only."),
    ("x-content-type-options", "X-Content-Type-Options", "low", "Ajouter X-Content-Type-Options: nosniff."),
    ("referrer-policy", "Referrer-Policy", "info", "Choisir une politique de référent explicite, par exemple strict-origin-when-cross-origin."),
    ("permissions-policy", "Permissions-Policy", "info", "Limiter explicitement les API navigateur inutiles."),
)


@dataclass(frozen=True, slots=True)
class SecurityProfile:
    """Résultat de contrôles publics, non intrusifs et reproductibles."""

    score: int
    grade: str
    findings: list[dict[str, object]]
    checks: list[dict[str, object]]
    tls: dict[str, object]
    endpoints: list[dict[str, object]]

    def as_dict(self) -> dict[str, object]:
        return {
            "score": self.score,
            "grade": self.grade,
            "findings": self.findings,
            "checks": self.checks,
            "tls": self.tls,
            "endpoints": self.endpoints,
            "method": "Contrôles publics HTTP/TLS/DNS, sans authentification ni exploitation.",
        }


def _grade(score: int) -> str:
    if score >= 90:
        return "A"
    if score >= 75:
        return "B"
    if score >= 60:
        return "C"
    if score >= 40:
        return "D"
    return "F"


def _severity_level(severity: str) -> str:
    if severity in {"high", "medium"}:
        return "warning"
    if severity == "low":
        return "note"
    return "info"


def _compact(value: object, limit: int = 420) -> str:
    return " ".join(str(value or "").split())[:limit]


def _finding(
    finding_id: str,
    title: str,
    severity: str,
    status: str,
    detail: str,
    recommendation: str,
    evidence: str,
    source_url: str,
    method: str,
) -> dict[str, object]:
    return {
        "id": finding_id,
        "title": title,
        "level": _severity_level(severity),
        "severity": severity,
        "status": status,
        "detail": detail,
        "recommendation": recommendation,
        "evidence": evidence,
        "source_url": source_url,
        "method": method,
        "observed_at": utc_now(),
    }


def _check(check_id: str, label: str, status: str, observed: str, source_url: str) -> dict[str, object]:
    return {
        "id": check_id,
        "label": label,
        "status": status,
        "observed": _compact(observed),
        "source_url": source_url,
    }


def _score(findings: list[dict[str, object]]) -> int:
    penalties = {"high": 25, "medium": 14, "low": 6, "info": 0}
    return max(0, min(100, 100 - sum(penalties.get(str(item.get("severity")), 0) for item in findings)))


def _certificate_name(value: object) -> str:
    if not isinstance(value, tuple):
        return ""
    parts: list[str] = []
    for group in value:
        if not isinstance(group, tuple):
            continue
        for key, item in group:
            parts.append(f"{key}={item}")
    return ", ".join(parts)


def _inspect_tls(page: FetchedPage) -> tuple[dict[str, object], list[dict[str, object]], list[dict[str, object]]]:
    parsed = urlsplit(page.url)
    if parsed.scheme != "https":
        return {"status": "not_applicable", "reason": "La cible utilise HTTP."}, [], [_check("tls", "TLS", "not_applicable", "HTTP", page.url)]

    findings: list[dict[str, object]] = []
    checks: list[dict[str, object]] = []
    tls_info: dict[str, object] = {"status": "unavailable", "host": parsed.hostname or "", "port": parsed.port or 443}
    host = parsed.hostname or ""
    try:
        context = ssl.create_default_context()
        with socket.create_connection((host, parsed.port or 443), timeout=8) as raw_socket:
            with context.wrap_socket(raw_socket, server_hostname=host) as tls_socket:
                certificate = tls_socket.getpeercert()
                version = tls_socket.version() or "unknown"
                cipher_info = tls_socket.cipher() or ("unknown", "", 0)
                not_after = str(certificate.get("notAfter", ""))
                expires_at = ""
                days_remaining: int | None = None
                if not_after:
                    try:
                        expires_at = datetime.fromtimestamp(ssl.cert_time_to_seconds(not_after), tz=timezone.utc).isoformat()
                        days_remaining = int((datetime.fromisoformat(expires_at) - datetime.now(timezone.utc)).total_seconds() // 86400)
                    except (TypeError, ValueError, OverflowError):
                        days_remaining = None
                tls_info = {
                    "status": "verified",
                    "host": host,
                    "port": parsed.port or 443,
                    "protocol": version,
                    "cipher": cipher_info[0],
                    "cipher_bits": cipher_info[2],
                    "certificate": {
                        "subject": _certificate_name(certificate.get("subject")),
                        "issuer": _certificate_name(certificate.get("issuer")),
                        "expires_at": expires_at,
                        "days_remaining": days_remaining,
                        "san_count": len(certificate.get("subjectAltName", ())),
                    },
                }
                checks.append(_check("tls", "TLS", "pass", f"{version} · {cipher_info[0]}", page.url))
                if version in {"TLSv1", "TLSv1.1", "SSLv3", "SSLv2"}:
                    findings.append(
                        _finding(
                            finding_id="legacy-tls",
                            title="Protocole TLS ancien observé",
                            severity="high",
                            status="review",
                            detail=f"Le serveur a négocié {version}, qui n'est plus recommandé pour une exposition publique.",
                            recommendation="Désactiver les protocoles hérités et conserver TLS 1.2 ou TLS 1.3 selon la compatibilité nécessaire.",
                            evidence=version,
                            source_url=page.url,
                            method="Handshake TLS vérifié",
                        )
                    )
                if days_remaining is not None and days_remaining < 30:
                    severity = "high" if days_remaining < 7 else "medium"
                    findings.append(
                        _finding(
                            finding_id="certificate-expiry",
                            title="Certificat TLS bientôt expiré",
                            severity=severity,
                            status="review",
                            detail=f"Le certificat présenté expire dans {max(days_remaining, 0)} jour(s).",
                            recommendation="Vérifier le renouvellement automatique et la chaîne de certificats avant l'échéance.",
                            evidence=expires_at or not_after,
                            source_url=page.url,
                            method="Certificat public présenté par TLS",
                        )
                    )
                elif days_remaining is not None:
                    checks.append(_check("tls-expiry", "Expiration du certificat", "pass", f"{days_remaining} jours restants", page.url))
    except ssl.SSLCertVerificationError as exc:
        tls_info.update({"status": "verification_error", "error_type": type(exc).__name__})
        checks.append(_check("tls", "TLS", "attention", "Validation du certificat non confirmée", page.url))
        findings.append(
            _finding(
                finding_id="certificate-validation",
                title="Validation du certificat TLS non confirmée",
                severity="medium",
                status="review",
                detail="La machine d'analyse n'a pas pu valider la chaîne présentée; cela peut provenir d'un certificat expiré, incomplet ou d'une autorité inconnue.",
                recommendation="Vérifier la chaîne, le nom d'hôte et la confiance de l'autorité de certification dans un environnement de référence.",
                evidence=type(exc).__name__,
                source_url=page.url,
                method="Handshake TLS avec validation système",
            )
        )
    except (OSError, ssl.SSLError, ValueError) as exc:
        tls_info.update({"status": "unavailable", "error_type": type(exc).__name__})
        checks.append(_check("tls", "TLS", "unknown", "Handshake indisponible depuis la machine locale", page.url))
    return tls_info, findings, checks


def _inspect_public_files(page: FetchedPage) -> tuple[list[dict[str, object]], list[dict[str, object]]]:
    endpoints: list[dict[str, object]] = []
    findings: list[dict[str, object]] = []
    for path, label in (("/.well-known/security.txt", "security.txt"), ("/robots.txt", "robots.txt"), ("/sitemap.xml", "sitemap.xml")):
        endpoint_url = urljoin(page.url, path)
        try:
            resource = fetch_page(endpoint_url, max_bytes=300_000)
        except (TechnologyFetchError, OSError, ValueError):
            continue
        if not 200 <= resource.status < 300:
            continue
        body = resource.body[:300_000]
        endpoints.append({"path": path, "label": label, "url": resource.url, "status": resource.status, "content_type": resource.content_type, "bytes": len(body)})
        if label == "security.txt":
            has_contact = bool(re.search(r"(?im)^contact\s*:", body))
            findings.append(
                _finding(
                    finding_id="security-txt-present",
                    title="Canal de signalement public détecté",
                    severity="info",
                    status="observed",
                    detail="Un fichier security.txt est publié; sa présence facilite le signalement responsable.",
                    recommendation="Maintenir un contact de sécurité valide et une date Expires conforme au format attendu.",
                    evidence=f"{resource.url} · Contact={'oui' if has_contact else 'non observé'}",
                    source_url=resource.url,
                    method="Lecture GET d'un chemin well-known standard",
                )
            )
        elif label == "robots.txt":
            disallow_count = len(re.findall(r"(?im)^\s*disallow\s*:", body))
            findings.append(
                _finding(
                    finding_id="robots-public",
                    title="Directives robots publiques observées",
                    severity="info",
                    status="observed",
                    detail=f"robots.txt est accessible et contient {disallow_count} directive(s) Disallow; ce fichier n'est pas un mécanisme de contrôle d'accès.",
                    recommendation="Ne jamais placer de secret dans des chemins référencés par robots.txt et protéger les ressources par authentification côté serveur.",
                    evidence=resource.url,
                    source_url=resource.url,
                    method="Lecture GET d'un fichier public standard",
                )
            )
    return endpoints, findings


def _inspect_cookies(page: FetchedPage) -> tuple[list[dict[str, object]], list[dict[str, object]]]:
    raw_header = page.headers.get("set-cookie", "")
    if not raw_header:
        return [], [_check("cookies", "Cookies", "pass", "Aucun cookie envoyé dans la réponse observée", page.url)]
    findings: list[dict[str, object]] = []
    checks: list[dict[str, object]] = []
    secure_page = urlsplit(page.url).scheme == "https"
    cookie_lines = [item.strip() for item in re.split(r"\r?\n", raw_header) if item.strip()]
    for line in cookie_lines[:20]:
        parts = [item.strip() for item in line.split(";")]
        if not parts or "=" not in parts[0]:
            continue
        name = parts[0].split("=", 1)[0].strip()
        attributes = {item.split("=", 1)[0].strip().lower() for item in parts[1:] if item.strip()}
        same_site = next((item.split("=", 1)[1].strip().lower() for item in parts[1:] if item.strip().lower().startswith("samesite=")), "")
        sensitive = bool(re.search(r"(?:session|sess|auth|token|sid|jwt|login|csrf|user|account)", name, re.I))
        checks.append(_check(f"cookie-{name}", f"Cookie {name}", "pass" if ("secure" in attributes or not secure_page) else "attention", f"Secure={'oui' if 'secure' in attributes else 'non'} · HttpOnly={'oui' if 'httponly' in attributes else 'non'} · SameSite={same_site or 'non défini'}", page.url))
        if secure_page and "secure" not in attributes:
            findings.append(_finding(f"cookie-secure-{name}", f"Cookie sans attribut Secure · {name}", "medium" if sensitive else "low", "review", "Un cookie est transmis sur HTTPS sans l'attribut Secure; un futur chemin HTTP pourrait l'exposer.", "Ajouter Secure à tous les cookies, surtout ceux qui portent une session ou un jeton.", f"Nom uniquement: {name}", page.url, "Analyse des attributs Set-Cookie"))
        if sensitive and "httponly" not in attributes:
            findings.append(_finding(f"cookie-httponly-{name}", f"Cookie sensible sans HttpOnly · {name}", "medium", "review", "Le nom du cookie ressemble à un identifiant de session ou d'authentification et HttpOnly n'est pas observé.", "Ajouter HttpOnly aux cookies qui ne doivent pas être lus par JavaScript.", f"Nom uniquement: {name}", page.url, "Analyse des attributs Set-Cookie"))
        if not same_site:
            findings.append(_finding(f"cookie-samesite-{name}", f"Cookie sans SameSite · {name}", "low", "review", "SameSite n'est pas observé dans le cookie public.", "Définir SameSite=Lax ou Strict selon le besoin fonctionnel; documenter les exceptions cross-site.", f"Nom uniquement: {name}", page.url, "Analyse des attributs Set-Cookie"))
        if same_site == "none" and "secure" not in attributes:
            findings.append(_finding(f"cookie-none-secure-{name}", f"SameSite=None sans Secure · {name}", "medium", "review", "SameSite=None nécessite normalement Secure dans les navigateurs modernes.", "Ajouter Secure ou revoir le besoin cross-site.", f"Nom uniquement: {name}", page.url, "Analyse des attributs Set-Cookie"))
    return findings[:20], checks


def assess_public_posture(page: FetchedPage, *, inspect_public_files: bool = False, include_tls: bool = True) -> dict[str, object]:
    """Run safe, read-only controls against a page already fetched in scope."""
    headers = {str(key).lower(): str(value) for key, value in page.headers.items()}
    findings: list[dict[str, object]] = []
    checks: list[dict[str, object]] = []
    endpoints: list[dict[str, object]] = []
    secure_page = urlsplit(page.url).scheme == "https"

    if secure_page:
        for header, label, severity, recommendation in SECURITY_HEADERS:
            value = headers.get(header, "").strip()
            if value:
                checks.append(_check(header, label, "pass", _compact(value), page.url))
            else:
                checks.append(_check(header, label, "attention", "Non observé dans la réponse", page.url))
                findings.append(_finding(f"missing-{header}", f"En-tête absent · {label}", severity, "review", f"{label} n'est pas observé dans la réponse publique.", recommendation, f"Header absent: {label}", page.url, "Analyse des en-têtes HTTP publics"))
        csp = headers.get("content-security-policy", "").lower()
        if csp and ("unsafe-inline" in csp or "unsafe-eval" in csp):
            findings.append(_finding("csp-unsafe-directive", "Directive CSP permissive observée", "low", "review", "La CSP publiée contient unsafe-inline ou unsafe-eval, ce qui réduit la protection contre certaines injections.", "Réduire progressivement ces directives et utiliser des nonce ou hash lorsque c'est compatible.", _compact(headers.get("content-security-policy", "")), page.url, "Analyse de la Content-Security-Policy"))
        frame_protected = bool(headers.get("x-frame-options")) or "frame-ancestors" in csp
        checks.append(_check("clickjacking", "Protection contre l'encadrement", "pass" if frame_protected else "attention", "X-Frame-Options ou frame-ancestors observé" if frame_protected else "Aucune directive observée", page.url))
        if not frame_protected:
            findings.append(_finding("missing-clickjacking-policy", "Protection contre le clickjacking non observée", "low", "review", "Ni X-Frame-Options ni frame-ancestors n'est observé dans la réponse publique.", "Ajouter frame-ancestors dans la CSP ou X-Frame-Options selon la compatibilité attendue.", "X-Frame-Options/frame-ancestors absents", page.url, "Analyse des en-têtes HTTP publics"))
    else:
        checks.append(_check("transport", "Transport chiffré", "attention", "URL HTTP", page.url))
        findings.append(_finding("http-transport", "Transport HTTP non chiffré", "medium", "review", "La cible a été fournie en HTTP; les données échangées peuvent être observées ou modifiées sur le trajet.", "Rediriger vers HTTPS et activer HSTS après validation du périmètre.", page.url, page.url, "Lecture de l'URL publique"))

    cookie_findings, cookie_checks = _inspect_cookies(page)
    findings.extend(cookie_findings)
    checks.extend(cookie_checks)

    allow_origin = headers.get("access-control-allow-origin", "").strip()
    allow_credentials = headers.get("access-control-allow-credentials", "").strip().lower() == "true"
    if allow_origin == "*":
        severity = "medium" if allow_credentials else "low"
        findings.append(_finding("cors-wildcard", "CORS permissif observé", severity, "review", "La réponse publique annonce Access-Control-Allow-Origin: *; cela doit être vérifié selon les routes et les données réellement accessibles.", "Limiter les origines autorisées sur les endpoints sensibles et éviter les credentials avec une origine wildcard.", f"Access-Control-Allow-Origin: * · credentials={'true' if allow_credentials else 'false'}", page.url, "Analyse des en-têtes CORS publics"))
    checks.append(_check("cors", "CORS", "attention" if allow_origin == "*" else "pass", allow_origin or "Aucun wildcard observé", page.url))

    for header in ("server", "x-powered-by", "x-aspnet-version", "x-generator"):
        value = headers.get(header, "").strip()
        if value:
            findings.append(_finding(f"banner-{header}", f"Bannière serveur exposée · {header}", "low", "observed", "La réponse divulgue une bannière de composant; ce n'est pas une vulnérabilité en soi, mais cela augmente la précision du fingerprinting public.", "Réduire les détails de version exposés lorsque cela ne gêne pas l'exploitation ni le support.", f"{header}: {_compact(value)}", page.url, "Analyse des en-têtes HTTP publics"))

    if secure_page and any(urlsplit(urljoin(page.url, raw)).scheme == "http" for raw in page.resource_urls):
        findings.append(_finding("mixed-content-reference", "Ressource HTTP référencée depuis HTTPS", "medium", "review", "Au moins une ressource publique est référencée en HTTP depuis une page HTTPS.", "Migrer les ressources vers HTTPS ou utiliser des URLs relatives/sécurisées.", "Une ressource http:// est présente dans le markup", page.url, "Analyse des URLs de ressources same-origin et publiques"))
    if secure_page and re.search(r"<form\b[^>]+action\s*=\s*['\"]http://", page.body, re.I):
        findings.append(_finding("insecure-form-action", "Formulaire envoyé vers HTTP", "medium", "review", "Un formulaire public semble poster vers une URL HTTP.", "Poster les données uniquement vers HTTPS et vérifier les redirections côté serveur.", "action=http://…", page.url, "Analyse du markup public"))

    tls_info: dict[str, object] = {}
    if include_tls:
        tls_info, tls_findings, tls_checks = _inspect_tls(page)
        findings.extend(tls_findings)
        checks.extend(tls_checks)
    if inspect_public_files:
        endpoints, endpoint_findings = _inspect_public_files(page)
        findings.extend(endpoint_findings)

    # Keep the report actionable without making it look like an exploit verdict.
    deduped: dict[str, dict[str, object]] = {}
    for item in findings:
        deduped[str(item["id"])] = item
    findings = list(deduped.values())[:40]
    score = _score(findings)
    return SecurityProfile(score, _grade(score), findings, checks, tls_info, endpoints).as_dict()


def assess_dns_posture(root_host: str, records: list[dict[str, str]]) -> dict[str, object]:
    """Assess public email/DNS hygiene from already collected DNS answers."""
    root = root_host.lower().rstrip(".")
    root_records = [record for record in records if record.get("host", "").lower().rstrip(".") == root]
    dmarc_records = [record for record in records if record.get("host", "").lower().rstrip(".") == f"_dmarc.{root}"]
    has_mx = any(record.get("type") == "MX" for record in root_records)
    has_spf = any(record.get("type") == "TXT" and record.get("value", "").lower().startswith("v=spf1") for record in root_records)
    has_dmarc = any(record.get("type") == "TXT" and record.get("value", "").lower().startswith("v=dmarc1") for record in dmarc_records)
    has_caa = any(record.get("type") == "CAA" for record in root_records)
    source_url = next((record.get("source_url", "") for record in records if record.get("source_url")), f"https://dns.google/resolve?name={root}&type=TXT")
    findings: list[dict[str, object]] = []
    checks = [
        _check("dns-mx", "Messagerie MX", "pass" if has_mx else "not_applicable", "Enregistrement MX observé" if has_mx else "Aucun MX observé", source_url),
        _check("dns-spf", "SPF", "pass" if has_spf or not has_mx else "attention", "SPF observé" if has_spf else "SPF non observé", source_url),
        _check("dns-dmarc", "DMARC", "pass" if has_dmarc or not has_mx else "attention", "DMARC observé" if has_dmarc else "DMARC non observé", source_url),
        _check("dns-caa", "CAA", "pass" if has_caa else "info", "CAA observé" if has_caa else "CAA non observé", source_url),
    ]
    if has_mx and not has_spf:
        findings.append(_finding("dns-missing-spf", "SPF non observé pour un domaine avec MX", "low", "review", "Un serveur de messagerie est publié mais aucun SPF n'est présent dans les réponses DNS collectées.", "Publier un SPF strict et le maintenir avec les fournisseurs réellement utilisés.", "MX présent · SPF absent", source_url, "DNS-over-HTTPS public"))
    if has_mx and not has_dmarc:
        findings.append(_finding("dns-missing-dmarc", "DMARC non observé pour un domaine avec MX", "medium", "review", "Aucune politique DMARC n'a été observée sur _dmarc; cela réduit la capacité à lutter contre l'usurpation d'adresse.", "Publier d'abord une politique DMARC de suivi (p=none), puis la renforcer après analyse des rapports.", "MX présent · _dmarc TXT absent", source_url, "DNS-over-HTTPS public"))
    if not has_caa:
        findings.append(_finding("dns-missing-caa", "CAA non observé", "info", "observed", "Aucun enregistrement CAA n'a été observé pour le domaine racine.", "Envisager CAA pour limiter les autorités de certification autorisées, après validation des certificats utilisés.", "CAA absent dans la collecte publique", source_url, "DNS-over-HTTPS public"))
    return {"findings": findings, "checks": checks, "score": _score(findings), "grade": _grade(_score(findings))}


def merge_dns_posture(profile: dict[str, object], dns_profile: dict[str, object]) -> dict[str, object]:
    findings = list(profile.get("findings", [])) + list(dns_profile.get("findings", []))
    checks = list(profile.get("checks", [])) + list(dns_profile.get("checks", []))
    deduped = {str(item.get("id")): item for item in findings}
    score = _score(list(deduped.values()))
    profile["findings"] = list(deduped.values())[:50]
    profile["checks"] = checks
    profile["score"] = score
    profile["grade"] = _grade(score)
    profile["dns"] = dns_profile
    return profile


def demo_security_profile(url: str) -> dict[str, object]:
    checks = [
        _check("tls", "TLS", "pass", "TLSv1.3 · AESGCM", url),
        _check("strict-transport-security", "HSTS", "pass", "max-age=31536000", url),
        _check("content-security-policy", "Content-Security-Policy", "pass", "default-src 'self'", url),
        _check("dns-dmarc", "DMARC", "pass", "p=quarantine", url),
    ]
    findings = [
        _finding(
            finding_id="demo-banner",
            title="Bannière de serveur à réduire",
            severity="low",
            status="observed",
            detail="La démo illustre une divulgation de bannière sans la présenter comme une vulnérabilité.",
            recommendation="Réduire les détails de version exposés publiquement.",
            evidence="server: demo-web/1.2",
            source_url=url,
            method="Démo locale sans requête réseau",
        )
    ]
    return SecurityProfile(94, "A", findings, checks, {"status": "verified", "protocol": "TLSv1.3", "cipher": "TLS_AES_256_GCM_SHA384"}, [{"path": "/.well-known/security.txt", "label": "security.txt", "status": 200, "url": urljoin(url, "/.well-known/security.txt")}]).as_dict()
