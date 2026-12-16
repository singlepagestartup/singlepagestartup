"""BDD checks for the certificates a client receives after provisioning and renewal."""

import hashlib
import json
import os
import socket
import ssl
import subprocess
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

import certificates
import sync_certificates as delivery
import tls_routes
import yaml
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from jinja2 import Template
from yaml_editor import entry

DEPLOYER = Path(__file__).resolve().parents[1]
MCP = "mcp.example.test"
HOST = "example.test"


def service(name, *, enabled="true", tls="true", replicas=1):
    labels = {
        "traefik.enable": enabled,
        "traefik.http.routers.app.rule": f"Host(`{name}`)",
        "traefik.http.routers.app.tls": tls,
    }
    return json.dumps(labels) + "\t" + json.dumps({"Replicated": {"Replicas": replicas}})


def executable(path, commands):
    path.write_text("#!/bin/bash\n" + commands)
    path.chmod(0o700)


class DeploymentTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.work = self.root / "deployer"
        self.work.mkdir()
        for script in ("get_env.sh", "get_environment_type.sh", "ansible_vars.sh"):
            (self.work / script).symlink_to(DEPLOYER / script)
        executable(self.work / "create_inventory.sh", "exit 0")
        self.env = {"PATH": f"{self.root}:" + os.environ["PATH"]}

    def invoke(self, script, *args):
        path = self.work / script
        if not path.exists():
            path.symlink_to(DEPLOYER / script)
        return subprocess.run(
            ["bash", "./" + script, *args],
            check=False,
            cwd=self.work,
            env=self.env,
            capture_output=True,
            text=True,
            timeout=15,
        )

    def test_renewal_uses_the_mcp_address_published_by_the_installer(self):
        (self.root / "mcp").mkdir()
        executable(self.root / "mcp/setup-project-mcp.sh", "exit 0")
        executable(self.work / "domain.sh", 'echo "$2" > address; exit 42')
        compose = Template((DEPLOYER / "mcp/docker-compose.mcp.yaml.j2").read_text())
        for subdomain, expected in [
            (None, MCP),
            ("", MCP),
            ("mcp", MCP),
            ("agents", "agents.example.test"),
        ]:
            with self.subTest(subdomain=subdomain):
                settings = f"DOMAIN={HOST}\nMCP_SERVICE_DOCKER_HUB_REPOSITORY_NAME=demo\n"
                if subdomain is not None:
                    settings += f"MCP_SERVICE_SUBDOMAIN={subdomain}\n"
                (self.work / ".env").write_text(settings)
                result = self.invoke("mcp.sh", "up")
                self.assertEqual(result.returncode, 42, result.stderr)
                address = (self.work / "address").read_text().strip()
                rendered = compose.render(SERVICE_NAME="mcp", SERVICE_URL=address)
                labels = yaml.safe_load(rendered)["services"]["mcp"]["deploy"]["labels"]
                router = dict(label.split("=", 1) for label in labels)
                self.assertEqual(list(tls_routes.service_domains(router, {})), [expected])

    def test_cloudflare_provisioning_never_invokes_certbot(self):
        executable(self.root / "ansible-playbook", 'echo "$1" >> plays')
        (self.work / ".env").write_text(
            f"DOMAIN={HOST}\nUSE_CLOUDFLARE_SSL=true\nCERTBOT_SERVICE_NAME=certbot\n"
        )
        self.invoke("certbot.sh", "up").check_returncode()
        self.invoke("domain.sh", "present", MCP, "mcp").check_returncode()
        self.assertEqual(
            (self.work / "plays").read_text().splitlines(),
            [
                "./cloudflare/dns_records.yaml",
                "./cloudflare/create_ssl_certificate.yaml",
                "./traefik/add_service_cert_to_traefik.yaml",
            ],
        )

    def test_domain_provisioning_propagates_delivery_failure(self):
        executable(
            self.root / "ansible-playbook",
            'if [[ "$1" == ./certbot/create_ssl_certificate.yaml ]]; then exit 13; fi',
        )
        (self.work / ".env").write_text(f"DOMAIN={HOST}\nUSE_CLOUDFLARE_SSL=false\n")
        self.assertEqual(self.invoke("domain.sh", "present", MCP, "mcp").returncode, 13)

    def test_a_partial_renewal_still_delivers_and_reports_the_error(self):
        executable(self.root / "certbot", "exit 7")
        executable(self.root / "python3", "echo synchronized")
        job = DEPLOYER / "certbot/certbot_renew_ssl_and_update_traefik.sh"
        result = subprocess.run(
            ["bash", job], check=False, env=self.env, text=True, capture_output=True
        )
        self.assertEqual(result.returncode, 7)
        self.assertIn("synchronized", result.stdout)
        executable(self.root / "certbot", "exit 0")
        executable(self.root / "python3", "exit 9")
        self.assertEqual(subprocess.run(["bash", job], check=False, env=self.env).returncode, 9)


class CertificateTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name)
        self.live = self.home / "live"
        self.certs = self.home / "certs"
        self.certs.mkdir()
        self.config = self.home / "traefik.yml"
        self.config.write_text(yaml.safe_dump({"tls": {"certificates": [entry(MCP)]}}))
        self.ca_key = ec.generate_private_key(ec.SECP256R1())
        self.ca_name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, "Test CA")])
        ca = (
            self.certificate(self.ca_name, self.ca_key, False)
            .add_extension(x509.BasicConstraints(ca=True, path_length=None), critical=True)
            .add_extension(
                x509.KeyUsage(False, False, False, False, False, True, True, False, False),
                critical=True,
            )
            .sign(self.ca_key, hashes.SHA256())
        )
        ca_file = self.home / "ca.pem"
        ca_file.write_bytes(ca.public_bytes(serialization.Encoding.PEM))
        trust = patch.dict(os.environ, SSL_CERT_FILE=str(ca_file))
        trust.start()
        self.addCleanup(trust.stop)
        self.issue(MCP)

    def certificate(self, subject, key, expired):
        now = datetime.now(timezone.utc)
        return (
            x509.CertificateBuilder()
            .serial_number(x509.random_serial_number())
            .issuer_name(self.ca_name)
            .subject_name(subject)
            .public_key(key.public_key())
            .not_valid_before(now - timedelta(days=2))
            .not_valid_after(now + timedelta(days=-1 if expired else 1))
            .add_extension(x509.SubjectKeyIdentifier.from_public_key(key.public_key()), False)
            .add_extension(
                x509.AuthorityKeyIdentifier.from_issuer_public_key(self.ca_key.public_key()), False
            )
        )

    def issue(self, name, *, expired=False, subject=None):
        directory = self.live / name
        directory.mkdir(parents=True, exist_ok=True)
        host = subject or name
        key = ec.generate_private_key(ec.SECP256R1())
        dn = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, host)])
        cert = (
            self.certificate(dn, key, expired)
            .add_extension(x509.SubjectAlternativeName([x509.DNSName(host)]), False)
            .sign(self.ca_key, hashes.SHA256())
        )
        (directory / "fullchain.pem").write_bytes(cert.public_bytes(serialization.Encoding.PEM))
        (directory / "privkey.pem").write_bytes(
            key.private_bytes(
                serialization.Encoding.PEM,
                serialization.PrivateFormat.PKCS8,
                serialization.NoEncryption(),
            )
        )

    def sync(self, rows, add=None):
        with patch("tls_routes.docker_output", side_effect=[list(range(len(rows))), rows]):
            delivery.synchronize(self.home, self.live, add)

    def test_changed_pairs_reload_once_and_noop_still_verifies_every_route(self):
        self.issue(HOST)
        self.config.write_text(
            yaml.safe_dump(
                {
                    "tls": {"certificates": [entry(HOST), entry("obsolete.example.test")]},
                    "other": "preserved",
                }
            )
        )
        services = [
            service(HOST),
            service(HOST),
            service("disabled", enabled="false"),
            service("telegram.example.test", replicas=0),
            service("acme", tls="false"),
        ]
        with (
            patch.object(delivery, "reload_traefik") as reload,
            patch.object(delivery, "verify_served") as verify,
        ):
            self.sync(services, add=MCP)
            self.sync(services + [service(MCP)])
            reload.assert_called_once()
            self.assertEqual(verify.call_count, 2)
            self.assertEqual(set(verify.call_args.args[0]), {HOST, MCP})
        config = yaml.safe_load(self.config.read_text())
        self.assertEqual(config["other"], "preserved")
        self.assertEqual(
            config["tls"]["certificates"], [entry(HOST), entry("obsolete.example.test"), entry(MCP)]
        )
        self.assertEqual((self.certs / f"{MCP}.key").stat().st_mode & 0o777, 0o600)

    def test_discovery_or_registration_failure_stops_before_writing(self):
        for rows in [
            [],
            [service(HOST)],
            [service("../invalid")],
            [service(MCP).replace("Host(", "HostRegexp(")],
        ]:
            with self.subTest(rows=rows), self.assertRaises((ValueError, RuntimeError)):
                self.sync(rows)
        with (
            patch("tls_routes.docker_output", side_effect=OSError("Docker unavailable")),
            self.assertRaisesRegex(OSError, "Docker unavailable"),
        ):
            delivery.synchronize(self.home, self.live)
        self.assertEqual(list(self.certs.iterdir()), [])

    def test_conflicting_registrations_block_delivery_but_extra_metadata_is_preserved(self):
        pair = dict(entry(MCP), stores=["default"])
        for conflict in [entry(MCP), dict(entry(MCP), keyFile="/custom.key")]:
            self.config.write_text(yaml.safe_dump({"tls": {"certificates": [pair, conflict]}}))
            with self.assertRaisesRegex(ValueError, MCP):
                self.sync([service(MCP)], add=MCP)
            self.assertEqual(list(self.certs.iterdir()), [])
        self.config.write_text(yaml.safe_dump({"tls": {"certificates": [pair]}}))
        with patch.object(delivery, "reload_traefik"), patch.object(delivery, "verify_served"):
            self.sync([service(MCP)], add=MCP)
        self.assertEqual(yaml.safe_load(self.config.read_text())["tls"]["certificates"], [pair])

    def test_first_dashboard_provisioning_registers_only_a_valid_pair(self):
        self.config.write_text(Template((DEPLOYER / "traefik/traefik.yml.j2").read_text()).render())
        dashboard = "traefik.example.test"
        with self.assertRaisesRegex(RuntimeError, dashboard):
            self.sync([service(dashboard)], add=dashboard)
        self.assertEqual(yaml.safe_load(self.config.read_text())["tls"]["certificates"], [])
        self.issue(dashboard)
        with patch.object(delivery, "reload_traefik"), patch.object(delivery, "verify_served"):
            self.sync([service(dashboard)], add=dashboard)
        self.assertEqual(
            yaml.safe_load(self.config.read_text())["tls"]["certificates"], [entry(dashboard)]
        )

    def test_invalid_last_pair_preserves_all_existing_files(self):
        self.issue(HOST)
        previous = self.certs / f"{HOST}.crt"
        previous.write_text("unchanged")
        for failure in ("missing", "key mismatch", "expired", "wrong host"):
            with self.subTest(failure=failure):
                if failure == "missing":
                    (self.live / MCP / "privkey.pem").unlink()
                elif failure == "key mismatch":
                    (self.live / MCP / "privkey.pem").write_bytes(
                        (self.live / HOST / "privkey.pem").read_bytes()
                    )
                elif failure == "expired":
                    self.issue(MCP, expired=True)
                else:
                    self.issue(MCP, subject=HOST)
                with self.assertRaisesRegex(RuntimeError, MCP):
                    self.sync([service(MCP)], add=HOST)
                self.assertEqual(previous.read_text(), "unchanged")
                self.assertEqual(
                    yaml.safe_load(self.config.read_text())["tls"]["certificates"], [entry(MCP)]
                )

    def test_interrupted_write_restores_the_original_pair(self):
        old = self.certs / "old"
        old.write_text("before")
        new = self.home / "new"
        new.write_text("after")
        with self.assertRaises(FileNotFoundError):
            certificates.publish(
                {old: new, self.certs / "second": self.home / "missing"}, self.home
            )
        self.assertEqual(old.read_text(), "before")

    def test_swarm_failure_is_retried_with_identical_files(self):
        with (
            patch.object(
                delivery, "reload_traefik", side_effect=[RuntimeError("paused"), None]
            ) as reload,
            patch.object(delivery, "verify_served") as verify,
        ):
            with self.assertRaisesRegex(RuntimeError, "paused"):
                self.sync([service(MCP)])
            verify.assert_not_called()
            self.sync([service(MCP)])
            self.assertEqual(reload.call_count, 2)
            verify.assert_called_once()

    def digest(self):
        pem = (self.live / MCP / "fullchain.pem").read_text()
        return hashlib.sha256(ssl.PEM_cert_to_DER_cert(pem)).digest()

    def probe(self, name, digest):
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(self.live / MCP / "fullchain.pem", self.live / MCP / "privkey.pem")
        connect = socket.create_connection
        with socket.socket() as listener, ThreadPoolExecutor(max_workers=1) as pool:
            listener.bind(("127.0.0.1", 0))
            listener.listen()
            listener.settimeout(5)

            def serve():
                client, _ = listener.accept()
                with client:
                    try:
                        context.wrap_socket(client, server_side=True).close()
                    except ssl.SSLError:
                        pass  # The client rejected the test certificate.

            server = pool.submit(serve)
            with patch(
                "certificates.socket.create_connection",
                side_effect=lambda address, timeout: connect(listener.getsockname(), timeout),
            ):
                certificates.verify_served({name: digest}, attempts=1)
            server.result()

    def test_https_requires_a_trusted_current_certificate_for_the_exact_route(self):
        digest = self.digest()
        self.probe(MCP, digest)
        with self.assertRaisesRegex(RuntimeError, "SHA-256"):
            self.probe(MCP, b"old")
        with self.assertRaisesRegex(RuntimeError, HOST):
            self.probe(HOST, digest)
        with (
            patch.dict(os.environ, SSL_CERT_FILE=str(self.home / "untrusted.pem")),
            self.assertRaisesRegex(RuntimeError, "CERTIFICATE_VERIFY_FAILED"),
        ):
            self.probe(MCP, digest)
        self.issue(MCP, expired=True)
        with self.assertRaisesRegex(RuntimeError, "expired"):
            self.probe(MCP, self.digest())

    @unittest.skipUnless(os.getenv("SPS_TEST_TRAEFIK") == "1", "requires local traefik:v3.7")
    def test_traefik_serves_the_renewed_certificate_after_one_reload(self):
        def docker(*args):
            return subprocess.check_output(["docker", *args], text=True, timeout=30).strip()

        with patch.object(delivery, "reload_traefik"), patch.object(delivery, "verify_served"):
            self.sync([service(MCP)])
        container = docker(
            "run",
            "--rm",
            "--pull=never",
            "-d",
            "-p",
            "127.0.0.1::8443",
            "-v",
            f"{self.certs}:/certs:ro",
            "-v",
            f"{self.config}:/etc/traefik/dynamic_conf/conf.yml:ro",
            "traefik:v3.7",
            "--providers.file.directory=/etc/traefik/dynamic_conf",
            "--entrypoints.websecure.address=:8443",
            "--entrypoints.websecure.http.tls=true",
            "--global.checknewversion=false",
            "--global.sendanonymoususage=false",
        )
        self.addCleanup(docker, "stop", "-t", "2", container)
        connect = socket.create_connection

        def local_traefik(address, timeout):
            self.assertEqual(address, (MCP, 443))
            port = int(docker("port", container, "8443/tcp").rsplit(":", 1)[1])
            return connect(("127.0.0.1", port), timeout)

        with (
            patch("certificates.socket.create_connection", side_effect=local_traefik),
            patch.object(
                delivery,
                "reload_traefik",
                side_effect=lambda: docker("restart", "-t", "1", container),
            ) as reload,
        ):
            certificates.verify_served({MCP: self.digest()})
            self.issue(MCP)
            with self.assertRaisesRegex(RuntimeError, "SHA-256"):
                certificates.verify_served({MCP: self.digest()}, attempts=1)
            self.sync([service(MCP)])
            self.sync([service(MCP)])
            reload.assert_called_once()
            certificates.verify_served({MCP: self.digest()}, attempts=1)
