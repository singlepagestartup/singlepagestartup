/**
 * Given a production Host and DNS challenges copied from the owners' accounts,
 * when Host deploys, the operator sees which records are live, pending or
 * blocked, without losing other DNS data or sending credentials to the site.
 */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
  copyFileSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

const execute = promisify(execFile);
const cwd = new URL("..", import.meta.url);
const domain = "example.test";
const bingName = "abc123." + domain;
const google = "google-site-verification=test_1-2";
const yandex = "yandex-verification: ab123";
const key = "test-cloudflare-credential";
const settings = {
  DOMAIN: domain,
  SERVICE_URL: domain,
  ROOT_CLOUDFLARE_ACCOUNT_EMAIL: "owner@example.test",
  ROOT_CLOUDFLARE_ACCOUNT_API_KEY: key,
  GOOGLE_SEARCH_CONSOLE_TXT_NAME: domain,
  GOOGLE_SEARCH_CONSOLE_TXT_VALUE: google,
  BING_WEBMASTER_CNAME_NAME: bingName,
  BING_WEBMASTER_CNAME_TARGET: "verify.bing.com",
  YANDEX_WEBMASTER_TXT_NAME: domain,
  YANDEX_WEBMASTER_TXT_VALUE: yandex,
};

async function deployment(t, records = []) {
  const requests = [];
  const writes = [];
  const options = {
    zones: [{ name: domain, id: "zone", status: "active" }],
    robots: "Sitemap: https://example.test/sitemap.xml",
    sitemap:
      '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"/>',
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const path = url.pathname;
    const name = url.searchParams.get("name");
    requests.push(path);
    function reply(data, status = 200) {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(data));
    }
    if (path.startsWith("/api/")) {
      assert.equal(req.headers["x-auth-key"], key);
      if (path === "/api/zones") {
        assert.equal(name, domain);
        assert.equal(url.searchParams.get("status"), "active");
        return reply({ success: true, result: options.zones });
      }
      assert.equal(path, "/api/zones/zone/dns_records");
      if (req.method === "GET") {
        const owner = url.searchParams.get("name.exact");
        const result = records.filter((record) => record.name === owner);
        return reply({
          success: true,
          result,
          result_info: { total_pages: options.partial === owner ? 2 : 1 },
        });
      }
      assert.equal(req.method, "POST");
      let text = "";
      for await (const chunk of req) text += chunk;
      const body = JSON.parse(text);
      writes.push(body);
      if (options.reject === body.content)
        return reply({ success: false, errors: [key] }, 403);
      records.push({
        ...body,
        content:
          body.type === "TXT" ? JSON.stringify(body.content) : body.content,
      });
      return reply({ success: true, result: body });
    }
    for (const header of ["x-auth-email", "x-auth-key", "authorization"]) {
      assert.equal(req.headers[header], undefined);
    }
    if (path === "/resolve") {
      const type = url.searchParams.get("type");
      if (options.answers) return reply(options.answers);
      return reply({
        Status: 0,
        Answer: records
          .filter((record) => record.name === name && record.type === type)
          .map((record) => ({
            name: name + ".",
            type: type === "TXT" ? 16 : 5,
            data: type === "TXT" ? record.content : record.content + ".",
          })),
      });
    }
    if (path === "/robots.txt") return res.end(options.robots);
    assert.equal(path, "/sitemap.xml");
    if (options.unavailable) return reply({}, 503);
    res.end(options.sitemap);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = "http://127.0.0.1:" + server.address().port;
  const endpoints = {
    cloudflare_api_url: base + "/api",
    webmaster_resolver_url: base + "/resolve",
    webmaster_site_url: base,
  };
  return {
    requests,
    writes,
    options,
    endpoints,
    async deploy(overrides = {}, branch = "", args = []) {
      const vars = {
        ...settings,
        ...endpoints,
        ...overrides,
      };
      const { stdout, stderr } = await execute(
        "ansible-playbook",
        [
          "-i",
          "localhost,",
          "./cloudflare/webmaster_dns.yaml",
          "--extra-vars",
          JSON.stringify(vars),
          ...args,
        ],
        { cwd, env: { ...process.env, BRANCH_NAME: branch }, timeout: 30000 },
      );
      assert.ok(!(stdout + stderr).includes(key));
      return stdout;
    },
  };
}

test("publishes both TXT records and an unproxied CNAME once alongside email settings", async (t) => {
  const mail = { name: domain, type: "TXT", content: "v=spf1 -all" };
  const records = [mail];
  const { deploy, writes, requests, endpoints } = await deployment(t, records);
  const directory = mkdtempSync(join(tmpdir(), "webmaster-host-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  for (const file of [
    "get_env.sh",
    "get_environment_type.sh",
    "host.sh",
    "ansible_vars.sh",
  ]) {
    copyFileSync(new URL(file, cwd), join(directory, file));
  }
  symlinkSync(new URL("cloudflare", cwd), join(directory, "cloudflare"));
  for (const file of [
    "create_inventory.sh",
    "domain.sh",
    "pull_docker_image.sh",
  ]) {
    writeFileSync(join(directory, file), "#!/bin/bash\nexit 0\n", {
      mode: 0o700,
    });
  }
  writeFileSync(
    join(directory, "ansible-playbook"),
    `#!/bin/bash
case "$*" in
    *host/create_host.yaml*) exit 0 ;;
    *host/fill_github.yaml*) exit "\${FAIL_HOST:-0}" ;;
esac
[[ "$*" == *"test-cloudflare-credential"* ]] && exit 2
export PATH="$ORIGINAL_PATH"
exec ansible-playbook "$@" --extra-vars "$ENDPOINTS"
`,
    { mode: 0o700 },
  );
  const env = {
    ...process.env,
    ORIGINAL_PATH: process.env.PATH,
    PATH: directory + ":" + process.env.PATH,
    ENDPOINTS: JSON.stringify(endpoints),
    BRANCH_NAME: "ansible-up",
  };
  const configured = {
    ...settings,
    HOST_SERVICE_REVALIDATION_SECRET: "deployment-fixture",
    HOST_SERVICE_NAME: "host",
    HOST_SERVICE_DOCKER_HUB_REPOSITORY_NAME: "example/host",
  };
  delete configured.SERVICE_URL;
  writeFileSync(
    join(directory, ".env"),
    Object.entries(configured)
      .map(([k, v]) => k + "=" + v)
      .join("\n"),
  );
  await assert.rejects(
    execute("bash", ["host.sh", "up"], {
      cwd: directory,
      env: { ...env, FAIL_HOST: "7" },
    }),
    { code: 7 },
  );
  assert.deepEqual(requests, []);
  const { stdout, stderr } = await execute("bash", ["host.sh", "up"], {
    cwd: directory,
    env,
    timeout: 30000,
  });
  assert.ok(!(stdout + stderr).includes(key));
  assert.deepEqual(writes, [
    { type: "TXT", name: domain, content: google, ttl: 1, proxied: false },
    {
      type: "CNAME",
      name: bingName,
      content: "verify.bing.com",
      ttl: 1,
      proxied: false,
    },
    { type: "TXT", name: domain, content: yandex, ttl: 1, proxied: false },
  ]);
  assert.equal(stdout.match(/visible in public DNS/g)?.length, 3);
  assert.equal(requests.filter((path) => path === "/resolve").length, 2);
  assert.match(
    stdout,
    /robots.txt links to https:\/\/example.test\/sitemap.xml/,
  );
  assert.match(stdout, /available \(urlset\)/);
  assert.match(await deploy(), /changed=0/);
  assert.equal(writes.length, 3);
  assert.deepEqual(records[0], mail);
});

test("preserves conflicting Bing and manual TXT records and distinguishes www from the zone", async (t) => {
  const { deploy, writes, options } = await deployment(t, [
    { name: bingName, type: "CNAME", content: "old.example.test" },
    { name: domain, type: "TXT", content: google },
  ]);
  options.sitemap = "<sitemapindex/>";
  const stdout = await deploy({
    SERVICE_URL: "www.example.test",
    YANDEX_WEBMASTER_TXT_NAME: "www.example.test",
  });
  assert.match(stdout, /Bing CNAME abc123.example.test conflict/);
  assert.match(stdout, /Google TXT example.test already present/);
  assert.deepEqual(
    writes.map((r) => r.name),
    ["www.example.test"],
  );
  assert.match(
    stdout,
    /missing link to https:\/\/www.example.test\/sitemap.xml/,
  );
  assert.match(stdout, /available \(sitemapindex\)/);
});

test("reports a proxied Bing CNAME and leaves an unreadable TXT record untouched", async (t) => {
  const { deploy, writes } = await deployment(t, [
    {
      name: bingName,
      type: "CNAME",
      content: "verify.bing.com.",
      proxied: true,
    },
    { name: domain, type: "TXT" },
  ]);
  const stdout = await deploy();
  assert.match(stdout, /Bing .*conflict \(disable proxy/);
  assert.match(stdout, /Google .*request failed/);
  assert.match(stdout, /Yandex .*request failed/);
  assert.deepEqual(writes, []);
});

test("an incomplete pair and a lookalike zone cannot block another provider", async (t) => {
  const { deploy, writes, options } = await deployment(t);
  options.answers = {
    Status: 0,
    Answer: [
      { type: 16, name: "other.test.", data: yandex },
      { type: 16, name: domain + ".", data: google },
    ],
  };
  options.sitemap = "<html>missing</html>";
  const stdout = await deploy({
    GOOGLE_SEARCH_CONSOLE_TXT_NAME: "otherexample.test",
    BING_WEBMASTER_CNAME_TARGET: "",
  });
  assert.match(stdout, /Google invalid/);
  assert.match(stdout, /Bing invalid/);
  assert.match(stdout, /Yandex TXT example.test created, pending/);
  assert.match(stdout, /unexpected root/);
  assert.deepEqual(
    writes.map((r) => r.content),
    [yandex],
  );
});

test("a rejected write and an incomplete listing leave independent checks running", async (t) => {
  const { deploy, writes, options } = await deployment(t);
  options.partial = bingName;
  options.reject = google;
  options.unavailable = true;
  const stdout = await deploy();
  assert.deepEqual(
    writes.map((r) => r.content),
    [google, yandex],
  );
  assert.match(stdout, /Google .*request failed/);
  assert.match(stdout, /Bing .*request failed/);
  assert.match(stdout, /Yandex .*visible in public DNS/);
  assert.match(stdout, /sitemap.xml unavailable/);
});

test("preview, dry runs, absent credentials and empty settings make no requests", async (t) => {
  const { deploy, requests, options } = await deployment(t);
  await deploy({ ENVIRONMENT_TYPE: "PREVIEW" });
  await deploy({}, "ansible-up-preview");
  await deploy({}, "", ["--check"]);
  const skipped = await deploy({ ROOT_CLOUDFLARE_ACCOUNT_API_KEY: "" });
  for (const service of ["Google", "Bing", "Yandex"]) {
    assert.match(
      skipped,
      new RegExp(service + " .*skipped. Cloudflare credentials"),
    );
  }
  await deploy(
    Object.fromEntries(
      Object.keys(settings)
        .filter((k) => k.includes("WEBMASTER") || k.startsWith("GOOGLE_"))
        .map((k) => [k, ""]),
    ),
  );
  assert.deepEqual(requests, []);
  options.zones = [];
  assert.match(await deploy(), /No active Cloudflare zone/);
  assert.deepEqual(requests, ["/api/zones"]);
});
