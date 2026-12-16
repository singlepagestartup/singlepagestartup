"""Read the TLS names published by SPS services on the Swarm manager."""

import json
import re
import subprocess

LABEL = re.compile(r"traefik\.http\.routers\.(.+)\.tls")
HOST = re.compile(r'Host\(\s*([`"])([^`"]+)\1\s*\)', re.IGNORECASE)
DNS_LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", re.ASCII)


def hostname(value):
    name = value.lower()
    if len(name) > 253 or not all(DNS_LABEL.fullmatch(part) for part in name.split(".")):
        raise ValueError(f"Invalid TLS hostname: {value!r}")
    return name


def service_domains(labels, mode):
    if mode.get("Replicated", {}).get("Replicas") == 0:
        return
    labels = {key.lower(): value for key, value in labels.items()}
    if labels.get("traefik.enable", "").lower() != "true":
        return
    for key, value in labels.items():
        router = LABEL.fullmatch(key)
        if not router or value.lower() != "true":
            continue
        rule = labels.get(key.removesuffix(".tls") + ".rule", "")
        match = HOST.fullmatch(rule.strip())
        if not match:
            raise ValueError(f"Expected a single Host rule for TLS router {router[1]}")
        yield hostname(match[2])


def docker_output(*args):
    return subprocess.check_output(["docker", "service", *args], text=True, timeout=30).splitlines()


def active_domains():
    # Project only the service labels and desired mode. Task specs contain secrets.
    ids = docker_output("ls", "--quiet", "--filter", "label=traefik.enable=true")
    if not ids:
        raise RuntimeError("Swarm returned no enabled Traefik services")
    rows = docker_output("inspect", "--format", "{{json .Spec.Labels}}\t{{json .Spec.Mode}}", *ids)
    if len(rows) != len(ids):
        raise RuntimeError("Swarm returned an incomplete service list")
    names = set()
    for row in rows:
        labels, mode = row.split("\t")
        names.update(service_domains(json.loads(labels), json.loads(mode)))
    if not names:
        raise RuntimeError("No active TLS routes found in Swarm")
    return names
