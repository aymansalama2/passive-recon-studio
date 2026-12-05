from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


@dataclass(slots=True)
class Evidence:
    category: str
    value: str
    label: str
    source: str
    source_url: str
    confidence: str = "medium"
    tags: list[str] = field(default_factory=list)
    details: dict[str, Any] = field(default_factory=dict)
    observed_at: str = field(default_factory=utc_now)
    evidence_id: str = field(default_factory=lambda: uuid4().hex[:12])

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(slots=True)
class SourceResult:
    source_id: str
    name: str
    method: str
    description: str
    status: str = "pending"
    count: int = 0
    note: str = ""
    error: str = ""
    started_at: str | None = None
    finished_at: str | None = None
    evidence: list[Evidence] = field(default_factory=list)

    def as_dict(self) -> dict[str, Any]:
        payload = asdict(self)
        payload["evidence"] = [item.as_dict() for item in self.evidence]
        return payload


@dataclass(slots=True)
class ReconReport:
    job_id: str
    target: str
    created_at: str
    mode: str
    status: str = "queued"
    progress: int = 0
    completed_at: str | None = None
    source_results: list[SourceResult] = field(default_factory=list)
    evidence: list[Evidence] = field(default_factory=list)
    findings: list[dict[str, Any]] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, Any]:
        payload = asdict(self)
        payload["source_results"] = [item.as_dict() for item in self.source_results]
        payload["evidence"] = [item.as_dict() for item in self.evidence]
        payload["stats"] = self.stats()
        return payload

    def stats(self) -> dict[str, int]:
        categories: dict[str, int] = {}
        for item in self.evidence:
            categories[item.category] = categories.get(item.category, 0) + 1
        subdomains = {
            item.value for item in self.evidence if item.category == "subdomain"
        }
        return {
            "total_evidence": len(self.evidence),
            "unique_values": len({item.value for item in self.evidence}),
            "subdomains": len(subdomains),
            "certificates": categories.get("certificate", 0),
            "archived_urls": categories.get("archived_url", 0),
            "dns_records": categories.get("dns_record", 0),
            "registrar_events": categories.get("registration", 0),
            "observations": categories.get("observation", 0),
        }
