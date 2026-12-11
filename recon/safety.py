from __future__ import annotations

import ipaddress
import re
from urllib.parse import urlsplit, urlunsplit


class TargetError(ValueError):
    """Cible non conforme au périmètre public autorisé."""


_LABEL_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")
_BLOCKED_SUFFIXES = (
    ".local",
    ".internal",
    ".intranet",
    ".localhost",
    ".test",
    ".invalid",
    ".example",
)


def normalize_target(raw: str) -> str:
    """Return a public DNS name, never an arbitrary URL or an IP address."""
    value = (raw or "").strip().lower()
    if not value:
        raise TargetError("Indiquez un nom de domaine public.")

    candidate = value if "://" in value else f"https://{value}"
    parsed = urlsplit(candidate)
    host = (parsed.hostname or "").rstrip(".")

    if not host:
        raise TargetError("Le nom de domaine est vide ou invalide.")
    if parsed.username or parsed.password or parsed.port:
        raise TargetError("Les identifiants et les ports ne sont pas acceptés.")
    if "/" in host or "@" in host:
        raise TargetError("Le domaine saisi n'est pas valide.")

    try:
        ipaddress.ip_address(host)
    except ValueError:
        pass
    else:
        raise TargetError("Cette version travaille sur des noms de domaine, pas sur des IP.")

    if host in {"localhost", "localhost.localdomain"} or host.endswith(_BLOCKED_SUFFIXES):
        raise TargetError("Les domaines locaux ou réservés sont refusés.")

    try:
        host = host.encode("idna").decode("ascii")
    except UnicodeError as exc:
        raise TargetError("Le nom de domaine internationalisé est invalide.") from exc

    labels = host.split(".")
    if len(labels) < 2 or len(host) > 253 or any(not _LABEL_RE.fullmatch(label) for label in labels):
        raise TargetError("Saisissez un domaine public complet, par exemple example.com.")
    if len(labels[-1]) < 2:
        raise TargetError("L'extension du domaine semble incomplète.")
    return host


def require_authorization(authorized: bool) -> None:
    if authorized is not True:
        raise TargetError(
            "Confirmez que vous êtes autorisé à analyser la surface publique de cette cible."
        )


def normalize_public_url(raw: str) -> str:
    """Normalize a public HTTP(S) URL without accepting credentials or local targets."""
    value = (raw or "").strip()
    if not value:
        raise TargetError("Indiquez une URL publique, par exemple https://example.com.")
    candidate = value if "://" in value else f"https://{value}"
    parsed = urlsplit(candidate)
    if parsed.scheme.lower() not in {"http", "https"}:
        raise TargetError("Seules les URL HTTP et HTTPS publiques sont acceptées.")
    try:
        port = parsed.port
    except ValueError as exc:
        raise TargetError("Le port de l'URL est invalide.") from exc
    host = (parsed.hostname or "").rstrip(".").lower()
    if not host:
        raise TargetError("L'URL ne contient pas de nom de domaine.")
    if parsed.username or parsed.password or port:
        raise TargetError("Les identifiants et les ports personnalisés sont refusés.")
    if host in {"localhost", "localhost.localdomain"} or host.endswith(_BLOCKED_SUFFIXES):
        raise TargetError("Les cibles locales ou réservées sont refusées.")
    try:
        ipaddress.ip_address(host)
    except ValueError:
        pass
    else:
        raise TargetError("Cette version travaille sur des URL de domaine, pas sur des IP.")
    try:
        host = host.encode("idna").decode("ascii")
    except UnicodeError as exc:
        raise TargetError("Le nom de domaine internationalisé est invalide.") from exc
    labels = host.split(".")
    if len(labels) < 2 or len(host) > 253 or any(not _LABEL_RE.fullmatch(label) for label in labels):
        raise TargetError("Saisissez une URL publique complète, par exemple https://example.com.")
    if len(labels[-1]) < 2:
        raise TargetError("L'extension du domaine semble incomplète.")
    path = parsed.path or "/"
    # Le fragment n'est jamais transmis au serveur; le conserver n'apporte rien à la cartographie.
    return urlunsplit((parsed.scheme.lower(), host, path, parsed.query, ""))
