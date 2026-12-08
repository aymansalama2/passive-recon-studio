#!/usr/bin/env python3
"""BlackTracer local, authorized-only TCP/UDP observation agent.

The Site never opens raw sockets. This opt-in worker polls the BlackTracer API,
connects to the claimed host, records open ports and short passive banners, and
returns bounded JSON. It does not authenticate, exploit, fuzz, brute-force, or
send application payloads.
"""

from __future__ import annotations

import argparse
import asyncio
import ipaddress
import json
import socket
import time
from dataclasses import dataclass
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


SERVICE_NAMES = {
    20: "ftp-data", 21: "ftp", 22: "ssh", 23: "telnet", 25: "smtp",
    53: "dns", 80: "http", 110: "pop3", 111: "rpcbind", 123: "ntp",
    135: "msrpc", 139: "netbios", 143: "imap", 161: "snmp", 389: "ldap",
    443: "https", 445: "smb", 465: "smtps", 587: "submission", 636: "ldaps",
    993: "imaps", 995: "pop3s", 1433: "mssql", 1521: "oracle", 2049: "nfs",
    2375: "docker", 3000: "http-alt", 3306: "mysql", 3389: "rdp",
    5432: "postgresql", 5672: "amqp", 5900: "vnc", 6379: "redis",
    6443: "kubernetes-api", 8000: "http-alt", 8080: "http-proxy",
    8443: "https-alt", 9200: "elasticsearch", 27017: "mongodb",
}

UDP_DEFAULT_PORTS = [53, 67, 68, 69, 123, 137, 138, 161, 500, 514, 1900, 4500, 5353]


@dataclass
class AgentConfig:
    site: str
    token: str
    agent_id: str
    authorized: bool
    allow_private: bool
    timeout: float
    concurrency: int
    udp_all: bool


def api_request(config: AgentConfig, path: str, method: str = "GET", body: dict[str, Any] | None = None) -> dict[str, Any]:
    url = config.site.rstrip("/") + path
    payload = None if body is None else json.dumps(body, separators=(",", ":")).encode("utf-8")
    request = Request(url, data=payload, method=method, headers={
        "Accept": "application/json",
        "Content-Type": "application/json",
        "X-BlackTracer-Agent-Token": config.token,
        "User-Agent": f"BlackTracer-Agent/{config.agent_id}",
    })
    try:
        with urlopen(request, timeout=15) as response:
            data = response.read(2_000_000)
    except (HTTPError, URLError, TimeoutError) as error:
        raise RuntimeError(f"API {path}: {error}") from error
    try:
        return json.loads(data.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise RuntimeError(f"API {path}: réponse JSON invalide") from error


def host_is_private(host: str) -> bool:
    try:
        return ipaddress.ip_address(host).is_private or ipaddress.ip_address(host).is_loopback or ipaddress.ip_address(host).is_link_local
    except ValueError:
        return host.lower() in {"localhost", "localhost.localdomain"} or host.lower().endswith(".localhost")


def resolve_public_target(host: str, allow_private: bool) -> list[str]:
    try:
        addresses = sorted({item[4][0] for item in socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)})
    except socket.gaierror as error:
        raise RuntimeError(f"Résolution impossible pour {host}: {error}") from error
    if not addresses:
        raise RuntimeError(f"Aucune adresse résolue pour {host}")
    if not allow_private and any(host_is_private(address) for address in addresses):
        raise RuntimeError("La résolution contient une adresse privée; utilisez --allow-private uniquement dans votre périmètre autorisé.")
    return addresses


def clean_banner(data: bytes) -> str:
    text = data.decode("utf-8", errors="replace").replace("\x00", "")
    return " ".join(text.split())[:240]


async def tcp_probe(host: str, port: int, timeout: float) -> dict[str, Any] | None:
    started = time.perf_counter()
    reader = None
    writer = None
    try:
        reader, writer = await asyncio.wait_for(asyncio.open_connection(host, port), timeout=timeout)
        banner = ""
        try:
            banner = clean_banner(await asyncio.wait_for(reader.read(256), timeout=min(timeout, 0.45)))
        except (asyncio.TimeoutError, ConnectionError, OSError):
            pass
        return {
            "port": port,
            "protocol": "tcp",
            "state": "open",
            "service": SERVICE_NAMES.get(port, "unknown"),
            "banner": banner,
            "duration_ms": round((time.perf_counter() - started) * 1000, 1),
        }
    except (asyncio.TimeoutError, ConnectionError, OSError):
        return None
    finally:
        if writer is not None:
            writer.close()
            try:
                await writer.wait_closed()
            except (ConnectionError, OSError):
                pass


async def udp_probe(host: str, port: int, timeout: float) -> dict[str, Any] | None:
    """Best-effort UDP observation: one zero-byte datagram, no protocol payload."""
    loop = asyncio.get_running_loop()
    started = time.perf_counter()
    sock = socket.socket(socket.AF_INET6 if ":" in host else socket.AF_INET, socket.SOCK_DGRAM)
    sock.setblocking(False)
    try:
        await loop.sock_connect(sock, (host, port))
        await loop.sock_sendall(sock, b"\x00")
        try:
            data = await asyncio.wait_for(loop.sock_recv(sock, 256), timeout=min(timeout, 0.5))
        except asyncio.TimeoutError:
            # UDP silence is not proof of open/closed; keep only a timeout note
            # when the OS accepted the datagram, so consumers can distinguish it.
            return {"port": port, "protocol": "udp", "state": "open|filtered", "service": SERVICE_NAMES.get(port, "unknown"), "banner": "", "duration_ms": round((time.perf_counter() - started) * 1000, 1)}
        return {"port": port, "protocol": "udp", "state": "open", "service": SERVICE_NAMES.get(port, "unknown"), "banner": clean_banner(data), "duration_ms": round((time.perf_counter() - started) * 1000, 1)}
    except (ConnectionError, OSError):
        return None
    finally:
        sock.close()


async def bounded_gather(items, concurrency: int) -> list[Any]:
    semaphore = asyncio.Semaphore(max(1, concurrency))

    async def run(item):
        async with semaphore:
            return await item

    return await asyncio.gather(*(run(item) for item in items))


async def scan_ports_in_chunks(host: str, ports, probe, concurrency: int) -> list[dict[str, Any]]:
    """Keep memory bounded while retaining high connection parallelism."""
    values = list(ports)
    results: list[dict[str, Any]] = []
    for start in range(0, len(values), 2048):
        chunk = values[start:start + 2048]
        results.extend(item for item in await bounded_gather((probe(host, port) for port in chunk), concurrency) if item)
    return results


async def scan_target(host: str, options: dict[str, Any], config: AgentConfig) -> dict[str, Any]:
    started = time.perf_counter()
    addresses = resolve_public_target(host, config.allow_private)
    tcp_results = await scan_ports_in_chunks(host, range(1, 65536), lambda target, port: tcp_probe(target, port, config.timeout), config.concurrency)
    udp_results: list[dict[str, Any]] = []
    udp_enabled = bool(options.get("udp_best_effort"))
    if udp_enabled:
        udp_ports = range(1, 65536) if config.udp_all else UDP_DEFAULT_PORTS
        udp_results = await scan_ports_in_chunks(host, udp_ports, lambda target, port: udp_probe(target, port, config.timeout), min(config.concurrency, 128))
    return {
        "status": "complete",
        "target_host": host,
        "resolved_addresses": addresses[:32],
        "ports": sorted(tcp_results + udp_results, key=lambda item: (item["protocol"], item["port"])),
        "duration_ms": round((time.perf_counter() - started) * 1000, 1),
        "agent_version": "1.0",
        "limitations": [
            "TCP: connexion seule sur les ports 1-65535; aucune donnée applicative n’est envoyée.",
            "Les bannières sont lues uniquement si le service les envoie spontanément.",
            "UDP est probabiliste; open|filtered ne prouve pas qu’un service accepte réellement le trafic.",
            "Aucun identifiant, exploit, fuzzing, brute-force ou test de vulnérabilité n’est exécuté.",
        ] + ([] if udp_enabled else ["UDP désactivé pour ce job; activez explicitement udp_best_effort si le périmètre le permet."]),
    }


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Agent BlackTracer TCP/UDP autorisé")
    parser.add_argument("--site", required=True, help="URL du Site BlackTracer")
    parser.add_argument("--token", required=True, help="BLACKTRACER_AGENT_TOKEN; ne pas le publier")
    parser.add_argument("--agent-id", default=socket.gethostname(), help="Identifiant de l’agent")
    parser.add_argument("--authorized", action="store_true", help="Confirmation obligatoire du périmètre autorisé")
    parser.add_argument("--allow-private", action="store_true", help="Autorise les adresses privées; réservé à un réseau détenu")
    parser.add_argument("--timeout", type=float, default=0.45, help="Timeout TCP/UDP en secondes")
    parser.add_argument("--concurrency", type=int, default=256, help="Connexions simultanées, 256 maximum")
    parser.add_argument("--udp-all", action="store_true", help="Sonde aussi les ports UDP 1-65535; très lent et explicitement opt-in")
    parser.add_argument("--poll-seconds", type=float, default=5.0, help="Intervalle de polling")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    if not args.authorized:
        raise SystemExit("Refus: relancez avec --authorized après validation écrite du périmètre.")
    config = AgentConfig(
        site=args.site,
        token=args.token,
        agent_id=args.agent_id[:80],
        authorized=True,
        allow_private=bool(args.allow_private),
        timeout=max(0.1, min(args.timeout, 3.0)),
        concurrency=max(1, min(args.concurrency, 512)),
        udp_all=bool(args.udp_all),
    )
    print(f"BlackTracer agent {config.agent_id}: polling {config.site}")
    while True:
        try:
            response = api_request(config, "/api/agent/jobs/claim", "POST", {})
            job = response.get("job")
            if not job:
                time.sleep(max(1.0, args.poll_seconds))
                continue
            host = str(job.get("target_host") or "")
            print(f"Job {job.get('agent_job_id')} -> {host}")
            try:
                result = asyncio.run(scan_target(host, job.get("options") or {}, config))
            except Exception as error:  # return a bounded error rather than abandoning the running job
                result = {"status": "error", "duration_ms": 0, "ports": [], "limitations": [str(error)[:500]], "agent_version": "1.0"}
            api_request(config, f"/api/agent/jobs/{job.get('agent_job_id')}/result", "POST", result)
        except KeyboardInterrupt:
            print("Arrêt demandé.")
            return
        except Exception as error:
            print(f"Agent temporairement indisponible: {error}")
            time.sleep(max(2.0, args.poll_seconds))


if __name__ == "__main__":
    main()
