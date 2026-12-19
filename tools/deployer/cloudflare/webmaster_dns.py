"""Publish verification records without replacing other Cloudflare zone data."""

import json
import re
import sys
import xml.etree.ElementTree as ET
from http.client import HTTPException
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


http = build_opener(NoRedirect)
REQUEST_ERRORS = (OSError, HTTPException, ValueError)
LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")


def read(url, *, headers=None, body=None, limit=2**20):
    request = Request(url, headers=headers or {}, data=body)
    with http.open(request, timeout=5) as response:
        content = response.read(limit + 1)
        if response.status not in (200, 201) or len(content) > limit:
            raise ValueError("Unexpected response")
        return content


def in_zone(name, domain):
    return (
        (name == domain or name.endswith("." + domain))
        and len(name) <= 253
        and all(LABEL.fullmatch(label) for label in name.split("."))
    )


def valid_record(provider, name, value, domain):
    if not in_zone(name, domain):
        return False
    if provider == "Bing":
        return name != domain and value == "verify.bing.com"
    prefix = "google-site-verification=" if provider == "Google" else "yandex-verification: "
    return value.startswith(prefix) and bool(
        re.fullmatch(r"[a-zA-Z0-9_=-]+", value[len(prefix):])
    )


def matches(kind, data, expected):
    if not isinstance(data, str):
        return False
    if kind == "CNAME":
        return data.lower().removesuffix(".") == expected
    # Cloudflare and public resolvers may return the DNS presentation quotes.
    return data in (expected, f'"{expected}"')


def cloudflare(config, path, record=None):
    headers = {
        "X-Auth-Email": config["email"],
        "X-Auth-Key": config["key"],
        "Content-Type": "application/json",
    }
    body = json.dumps(record).encode() if record else None
    reply = json.loads(read(config["api"] + path, headers=headers, body=body))
    if not isinstance(reply, dict) or reply.get("success") is not True:
        raise ValueError("Cloudflare rejected the request")
    if record:
        return
    results = reply.get("result")
    info = reply.get("result_info", {})
    if (
        not isinstance(results, list)
        or not all(isinstance(item, dict) for item in results)
        or not isinstance(info, dict)
        or info.get("total_pages", 1) not in (0, 1)
        or info.get("total_count", len(results)) != len(results)
    ):
        raise ValueError("Incomplete Cloudflare response")
    return results


def active_zone(config, domain):
    query = urlencode({"name": domain, "status": "active"})
    zones = cloudflare(config, "/zones?" + query)
    if not zones:
        return None
    zone = zones[0]
    if (
        len(zones) != 1
        or zone.get("name") != domain
        or zone.get("status") != "active"
        or not zone.get("id")
    ):
        raise ValueError("Ambiguous zone")
    return zone["id"]


def publish(config, zone, kind, name, value):
    path = f"/zones/{zone}/dns_records"
    query = urlencode({"name.exact": name, "per_page": 1000})
    records = cloudflare(config, path + "?" + query)
    for record in records:
        if (
            record.get("name") != name
            or not record.get("type")
            or (record["type"] == kind and not isinstance(record.get("content"), str))
        ):
            raise ValueError("Unexpected Cloudflare record")
        if record["type"] == kind and matches(kind, record.get("content"), value):
            if kind == "CNAME" and record.get("proxied"):
                return "conflict (disable proxy for verification)"
            return "already present"
    if (kind == "CNAME" and records) or any(
        record["type"] in ("CNAME", "NS") for record in records
    ):
        return "conflict (existing record preserved)"
    record = {"type": kind, "name": name, "content": value, "ttl": 1, "proxied": False}
    cloudflare(config, path, record)
    return "created"


def public_answers(resolver, kind, name):
    query = urlencode({"name": name, "type": kind})
    try:
        url = resolver + "?" + query
        reply = json.loads(read(url, headers={"Accept": "application/dns-json"}))
    except REQUEST_ERRORS:
        return None
    if not isinstance(reply, dict) or reply.get("TC"):
        return None
    if reply.get("Status") == 3:
        return []
    answers = reply.get("Answer", [])
    if reply.get("Status") != 0 or not isinstance(answers, list):
        return None
    return [
        answer.get("data")
        for answer in answers
        if isinstance(answer, dict)
        and answer.get("type") == (5 if kind == "CNAME" else 16)
        and str(answer.get("name", "")).lower().removesuffix(".") == name
    ]


def check_site(origin, host):
    sitemap = f"https://{host}/sitemap.xml"
    try:
        robots = read(origin + "/robots.txt").decode("utf-8-sig")
        for line in robots.splitlines():
            field, _, link = line.partition("#")[0].partition(":")
            if field.strip().lower() == "sitemap" and link.strip() == sitemap:
                yield f"robots.txt links to {sitemap}"
                break
        else:
            yield f"robots.txt missing link to {sitemap}"
    except REQUEST_ERRORS:
        yield "robots.txt unavailable. Retry after Host is ready."

    # Only request the deployed Host, even if robots.txt points elsewhere.
    try:
        document = read(origin + "/sitemap.xml", limit=50 * 1024 * 1024)
        root = ET.fromstring(document).tag.rsplit("}", 1)[-1]
        if root in ("urlset", "sitemapindex"):
            yield f"sitemap.xml available ({root})"
        else:
            yield "sitemap.xml has an unexpected root element"
    except (ET.ParseError, LookupError):
        yield "sitemap.xml is not valid XML"
    except REQUEST_ERRORS:
        yield "sitemap.xml unavailable. Retry after Host is ready."


def run(config):
    domain = config["domain"].lower().removesuffix(".")
    host = config["host"].lower().removesuffix(".")
    report = []
    pending = []
    for provider in ("Google", "Bing", "Yandex"):
        name, value = config[provider.lower()]
        if not name and not value:
            report.append(f"{provider} skipped (not configured)")
            continue
        name = name.lower().removesuffix(".")
        if provider == "Bing":
            value = value.lower().removesuffix(".")
        if not valid_record(provider, name, value, domain):
            report.append(f"{provider} invalid DNS name or value. Check both fields for {domain}.")
            continue
        pending.append((provider, "CNAME" if provider == "Bing" else "TXT", name, value))

    result = {"changed": False, "report": report}
    if not pending:
        return result

    def skip_pending(reason):
        for provider, kind, name, _ in pending:
            report.append(f"{provider} {kind} {name} skipped. {reason}")
        return result

    if not in_zone(domain, domain) or not in_zone(host, domain):
        return skip_pending("Check DOMAIN and the Host subdomain.")
    if not config["key"] or not config["email"]:
        return skip_pending("Cloudflare credentials are missing.")
    try:
        zone = active_zone(config, domain)
    except REQUEST_ERRORS:
        return skip_pending(f"Cannot check the Cloudflare zone for {domain}. Check access and retry.")
    if not zone:
        return skip_pending(f"No active Cloudflare zone for {domain}.")

    published = []
    for provider, kind, name, value in pending:
        label = f"{provider} {kind} {name}"
        try:
            status = publish(config, zone, kind, name, value)
        except REQUEST_ERRORS:
            report.append(f"{label} Cloudflare request failed. Check permissions and retry.")
            continue
        if status in ("created", "already present"):
            result["changed"] |= status == "created"
            published.append((f"{label} {status}", kind, name, value))
        else:
            report.append(f"{label} {status}")

    # Query only after both TXT writes, otherwise the first answer can cache
    # a partial record set for the second provider.
    answers = {}
    for label, kind, name, value in published:
        if (kind, name) not in answers:
            answers[kind, name] = public_answers(config["resolver"], kind, name)
        values = answers[kind, name]
        if values is None:
            report.append(f"{label}, public DNS unavailable")
        elif any(matches(kind, data, value) for data in values):
            report.append(f"{label}, visible in public DNS")
        else:
            report.append(f"{label}, pending in public DNS. Check again later.")
    report.extend(check_site(config["origin"], host))
    return result


if __name__ == "__main__":
    print(json.dumps(run(json.load(sys.stdin))))
