"""Deliver existing Let's Encrypt certificates to this SPS installation."""

import argparse
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import yaml
from certificates import publish, stage_pair, verify_served
from tls_routes import active_domains, hostname
from yaml_editor import configuration_lock, register, require_registered


def reload_traefik():
    print("Applying changed TLS files to Traefik", flush=True)
    subprocess.run(
        ["docker", "service", "update", "--force", "traefik_traefik"],
        check=True,
        timeout=180,
    )


def synchronize(home: Path, live: Path, add=None):
    config_path = home / "traefik.yml"
    config = yaml.safe_load(config_path.read_text())
    names = active_domains()
    registration_changed = False
    if add:
        # Application stacks start after their domain is provisioned.
        name = hostname(add)
        names.add(name)
        registration_changed = register(config, name)
    require_registered(config, names)

    pending = home / ".traefik-reload-required"
    expected = {}
    changes = {}
    with TemporaryDirectory(dir=home, prefix=".certificates-") as directory:
        stage = Path(directory)
        for name in sorted(names):
            digest, files = stage_pair(name, live, stage, home / "certs")
            expected[name] = digest
            changes.update(files)
        if registration_changed:
            staged_config = stage / "traefik.yml"
            staged_config.write_text(yaml.safe_dump(config))
            changes[config_path] = staged_config
        # Older installations may have world-readable copies of unchanged keys.
        for name in names:
            key = home / "certs" / f"{name}.key"
            if key not in changes and key.stat().st_mode & 0o077:
                key.chmod(0o600)
        if changes:
            # A crash or failed Swarm update must be retried even when files match.
            pending.touch(mode=0o600)
            publish(changes, stage)

    if pending.exists():
        reload_traefik()
        pending.unlink()
    verify_served(expected)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--add", help="Register this service before its stack starts")
    args = parser.parse_args()
    with configuration_lock():
        synchronize(Path("/home/code"), Path("/etc/letsencrypt/live"), args.add)


if __name__ == "__main__":
    try:
        main()
    except (
        OSError,
        TypeError,
        ValueError,
        RuntimeError,
        subprocess.SubprocessError,
        yaml.YAMLError,
    ) as error:
        sys.exit(f"Certificate delivery failed: {error}")
