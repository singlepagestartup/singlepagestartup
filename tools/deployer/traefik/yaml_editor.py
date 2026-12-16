"""Maintain Traefik's file-provider entries, preserving unrelated configuration."""

import fcntl
import sys
from contextlib import contextmanager
from pathlib import Path

import yaml


@contextmanager
def configuration_lock():
    with Path("/run/lock/sps-traefik-certificates.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as error:
            raise RuntimeError("Another Traefik certificate update is in progress") from error
        yield


def entry(domain):
    return {"certFile": f"/certs/{domain}.crt", "keyFile": f"/certs/{domain}.key"}


def certificates(config):
    if not isinstance(config, dict):
        raise TypeError("Invalid traefik.yml")
    tls = config.setdefault("tls", {})
    if not isinstance(tls, dict):
        raise TypeError("Invalid tls section in traefik.yml")
    if tls.get("certificates") is None:
        tls["certificates"] = []
    entries = tls["certificates"]
    if not isinstance(entries, list) or not all(isinstance(item, dict) for item in entries):
        raise TypeError("Invalid tls.certificates in traefik.yml")
    return entries


def registered(entries, domain):
    pair = entry(domain)
    matches = [item for item in entries if any(item.get(k) == v for k, v in pair.items())]
    if not matches:
        return False
    if len(matches) != 1 or not all(matches[0].get(k) == v for k, v in pair.items()):
        raise ValueError(f"{domain}: conflicting Traefik certificate paths")
    return True


def register(config, domain):
    entries = certificates(config)
    if registered(entries, domain):
        return False
    entries.append(entry(domain))
    return True


def require_registered(config, names):
    entries = certificates(config)
    for name in sorted(names):
        if not registered(entries, name):
            raise ValueError(f"{name}: expected one registered certificate and key in traefik.yml")


def main():
    domain = sys.argv[1]
    action = sys.argv[2] if len(sys.argv) > 2 else "add"
    path = Path("/home/code/traefik.yml")
    config = yaml.safe_load(path.read_text())
    if action == "add":
        register(config, domain)
    elif action == "remove":
        pair = entry(domain)
        entries = certificates(config)
        entries[:] = [
            item for item in entries if not all(item.get(k) == v for k, v in pair.items())
        ]
    else:
        sys.exit("Usage: python3 yaml_editor.py <domain> [add|remove]")
    path.write_text(yaml.safe_dump(config))


if __name__ == "__main__":
    with configuration_lock():
        main()
