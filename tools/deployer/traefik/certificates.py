"""Stage Certbot pairs and verify the certificate served for each hostname."""

import hashlib
import os
import shutil
import socket
import ssl
import subprocess
import time
from pathlib import Path


def validate_pair(name: str, chain: Path, key: Path) -> bytes:
    # Validate exactly the staged bytes, including the private key match.
    ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER).load_cert_chain(chain, key, password=b"")
    result = subprocess.run(
        [
            "openssl",
            "verify",
            "-purpose",
            "sslserver",
            "-verify_hostname",
            name,
            "-untrusted",
            str(chain),
            str(chain),
        ],
        check=False,
        capture_output=True,
        text=True,
        timeout=10,
    )
    if result.returncode:
        raise ValueError(f"OpenSSL verification failed: {result.stderr.strip()}")
    leaf, end, _ = chain.read_text().partition("-----END CERTIFICATE-----")
    return hashlib.sha256(ssl.PEM_cert_to_DER_cert(leaf + end)).digest()


def stage_pair(name: str, live: Path, stage: Path, destination: Path):
    chain = stage / f"{name}.crt"
    key = stage / f"{name}.key"
    try:
        shutil.copyfile(live / name / "fullchain.pem", chain)
        shutil.copyfile(live / name / "privkey.pem", key)
        key.chmod(0o600)
        digest = validate_pair(name, chain, key)
        changes = {}
        for source in (chain, key):
            target = destination / source.name
            if target.is_symlink():
                raise ValueError(f"refusing to overwrite symlink {target}")
            if not target.exists() or target.read_bytes() != source.read_bytes():
                changes[target] = source
        return digest, changes
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        raise RuntimeError(f"{name}: certificate preparation failed: {error}") from error


def publish(changes, stage: Path):
    """Replace individual files atomically. Restore prior files on a write failure."""
    replaced = {}
    try:
        for target, source in changes.items():
            previous = None
            if target.exists():
                previous = stage / (target.name + ".previous")
                os.link(target, previous)
            os.replace(source, target)
            replaced[target] = previous
    except OSError:
        for target, previous in reversed(replaced.items()):
            if previous is None:
                target.unlink()
            else:
                os.replace(previous, target)
        raise


def verify_served(expected: dict[str, bytes], attempts=6):
    context = ssl.create_default_context()
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    pending = dict(expected)
    failures = {}
    for attempt in range(attempts):
        if attempt:
            time.sleep(2)
        for name in list(pending):
            try:
                with (
                    socket.create_connection((name, 443), timeout=5) as connection,
                    context.wrap_socket(connection, server_hostname=name) as tls,
                ):
                    digest = hashlib.sha256(tls.getpeercert(binary_form=True)).digest()
                if digest != pending[name]:
                    raise ValueError(f"expected SHA-256 {pending[name].hex()}, got {digest.hex()}")
                del pending[name]
                print(f"{name}: verified HTTPS certificate SHA-256 {digest.hex()}")
            except (OSError, ValueError) as error:
                failures[name] = str(error)
        if not pending:
            return
    raise RuntimeError(
        "HTTPS verification failed: " + "; ".join(f"{name}: {failures[name]}" for name in pending)
    )
