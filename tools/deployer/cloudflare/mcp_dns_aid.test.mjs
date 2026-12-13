import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import test from "node:test";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const deployer = new URL("..", import.meta.url);
const domain = "example.test";
const owner = "_mcp._agents.example.test";
const comment = "SPS MCP DNS-AID (example/production)";
const key = "test-cloudflare-api-key";

function binding(id, overrides = {}) {
  return {
    id,
    type: "SVCB",
    name: owner,
    ttl: 3600,
    data: {
      priority: 1,
      target: "mcp.example.test",
      value: "port=443 alpn=h2",
    },
    ...overrides,
  };
}

async function mockCloudflare(t, records = []) {
  const requests = [];
  const mutations = [];
  let rejectWrites = false;
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const method = request.method;
    requests.push({ method, url });
    const send = (status, json) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(json));
    };

    if (request.headers["x-auth-key"] !== key) {
      return send(403, { success: false });
    }

    switch (`${method} ${url.pathname}`) {
      case "GET /client/v4/zones":
        assert.equal(url.searchParams.get("name"), domain);
        assert.equal(url.searchParams.get("status"), "active");
        return send(200, {
          success: true,
          result: [{ name: domain, id: "zone-id" }],
        });
      case "GET /client/v4/zones/zone-id/dns_records":
        assert.equal(url.searchParams.get("match"), "any");
        return send(200, {
          success: true,
          result: records.filter(
            (record) =>
              record.name === url.searchParams.get("name.exact") ||
              record.comment === url.searchParams.get("comment.exact"),
          ),
          result_info: { total_pages: 1 },
        });
      case "GET /client/v4/zones/zone-id/dnssec":
        return send(200, { success: true, result: { status: "pending" } });
    }

    const chunks = [];
    for await (const chunk of request) {
      chunks.push(chunk);
    }
    const content = Buffer.concat(chunks).toString();
    const body = content ? JSON.parse(content) : undefined;
    const recordId = url.pathname.split("/").at(-1);
    mutations.push({ method, recordId, body });

    if (rejectWrites) {
      return send(400, { success: false, errors: [{ message: key }] });
    }

    if (method === "POST") {
      records.push({ id: "sps-record", ...body });
    } else {
      const index = records.findIndex((record) => record.id === recordId);
      if (index === -1) return send(404, { success: false });
      if (method === "PATCH") records[index] = { id: recordId, ...body };
      if (method === "DELETE") records.splice(index, 1);
    }
    return send(200, { success: true });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  return {
    requests,
    mutations,
    rejectWrites() {
      rejectWrites = true;
    },
    playbook(overrides = {}, { args = [], branch = "" } = {}) {
      return execFileAsync(
        "ansible-playbook",
        [
          "-i",
          "localhost,",
          "./cloudflare/mcp_dns_aid.yaml",
          "--extra-vars",
          JSON.stringify({
            cloudflare_api_url: `http://127.0.0.1:${server.address().port}/client/v4`,
            STATE: "present",
            DOMAIN: domain,
            SERVICE_URL: "mcp.example.test",
            HOST_PUBLIC_MCP_URL: "https://mcp.example.test/mcp",
            PROJECT_NAME: "example",
            ROOT_CLOUDFLARE_ACCOUNT_EMAIL: "cloudflare@example.test",
            ROOT_CLOUDFLARE_ACCOUNT_API_KEY: key,
            ...overrides,
          }),
          ...args,
        ],
        {
          cwd: deployer,
          env: { ...process.env, BRANCH_NAME: branch },
          timeout: 30000,
        },
      );
    },
  };
}

test("publishes the local endpoint with one SVCB record and repeats without writing", async (t) => {
  const cloudflare = await mockCloudflare(t);
  const { stdout } = await cloudflare.playbook({
    HOST_PUBLIC_MCP_URL: "https://mcp.example.test/mcp/",
  });
  assert.match(stdout, /DNSSEC for example.test is not confirmed/);
  assert.deepEqual(cloudflare.mutations, [
    {
      method: "POST",
      recordId: "dns_records",
      body: {
        type: "SVCB",
        name: owner,
        ttl: 3600,
        proxied: false,
        comment,
        data: {
          priority: 1,
          target: "mcp.example.test.",
          value: 'alpn="h2" port=443',
        },
      },
    },
  ]);
  await cloudflare.playbook();
  assert.equal(cloudflare.mutations.length, 1);
});

test("uses the preview website name and updates the owned target when MCP moves", async (t) => {
  const previewOwner = "_mcp._agents.preview.example.test";
  const records = [
    binding("production", { comment }),
    binding("preview", {
      name: previewOwner,
      comment: "SPS MCP DNS-AID (example/preview)",
    }),
  ];
  const cloudflare = await mockCloudflare(t, records);
  await cloudflare.playbook(
    {
      ENVIRONMENT_TYPE: "",
      HOST_SERVICE_SUBDOMAIN: "preview",
      SERVICE_URL: "preview-mcp.example.test",
      HOST_PUBLIC_MCP_URL: "https://preview-mcp.example.test/mcp",
    },
    { branch: "ansible-up-preview" },
  );
  assert.equal(cloudflare.requests[0].url.searchParams.get("name"), domain);
  assert.deepEqual(
    cloudflare.mutations.map(({ method, recordId }) => [method, recordId]),
    [["PATCH", "preview"]],
  );
  assert.equal(records[0].data.target, "mcp.example.test");
  assert.equal(records[1].name, previewOwner);
  assert.equal(records[1].data.target, "preview-mcp.example.test.");
});

test("retains a matching manual binding and leaves a conflicting record in place", async (t) => {
  const records = [
    binding("manual", {
      ttl: 300,
      content: '1 MCP.example.test. port=443 alpn="h2"',
      data: undefined,
    }),
  ];
  const cloudflare = await mockCloudflare(t, records);
  await cloudflare.playbook();
  assert.equal(cloudflare.mutations.length, 0);

  records[0].content = '1 other.example.test. alpn="h2" port=443';
  const { stdout } = await cloudflare.playbook();
  assert.match(stdout, /conflicting discovery record/);
  assert.equal(cloudflare.mutations.length, 0);
});

test("keeps the equivalent record when cleaning up older owned records", async (t) => {
  const records = [
    binding("older", {
      comment,
      data: {
        priority: 1,
        target: "old-mcp.example.test.",
        value: "alpn=h2 port=443",
      },
    }),
    binding("current", { comment }),
  ];
  const cloudflare = await mockCloudflare(t, records);
  await cloudflare.playbook();
  assert.deepEqual(
    cloudflare.mutations.map(({ method, recordId }) => [method, recordId]),
    [["DELETE", "older"]],
  );
  assert.equal(records[0].id, "current");
});

test("withdraws only owned SVCB records when the link is cleared, external or the stack is removed", async (t) => {
  const records = [
    binding("manual", { data: { priority: 1, target: "other.example.test" } }),
    binding("preview", { comment: "SPS MCP DNS-AID (example/preview)" }),
  ];
  const cloudflare = await mockCloudflare(t, records);
  for (const vars of [
    { HOST_PUBLIC_MCP_URL: "" },
    { HOST_PUBLIC_MCP_URL: "https://external.example.test/mcp" },
    { STATE: "absent" },
  ]) {
    records.push(binding("owned", { comment }));
    await cloudflare.playbook(vars);
    assert.deepEqual(
      records.map(({ id }) => id),
      ["manual", "preview"],
    );
  }
  await cloudflare.playbook({ HOST_PUBLIC_MCP_URL: "" });
  assert.deepEqual(
    cloudflare.mutations.map(({ method, recordId }) => [method, recordId]),
    Array.from({ length: 3 }, () => ["DELETE", "owned"]),
  );
});

test("skips network requests without credentials and in check mode", async (t) => {
  const cloudflare = await mockCloudflare(t);
  const { stdout } = await cloudflare.playbook({
    ROOT_CLOUDFLARE_ACCOUNT_API_KEY: "",
  });
  assert.match(stdout, /Skipping MCP DNS-AID/);
  const preview = await cloudflare.playbook({}, { args: ["--check"] });
  assert.match(preview.stdout, /alpn/);
  assert.equal(cloudflare.requests.length, 0);
});

test("cannot withdraw another project's record when its own project name is empty", async (t) => {
  const records = [binding("another-project", { comment })];
  const cloudflare = await mockCloudflare(t, records);
  const { stdout } = await cloudflare.playbook({
    PROJECT_NAME: "",
    STATE: "absent",
  });
  assert.match(stdout, /Set PROJECT_NAME/);
  assert.equal(cloudflare.requests.length, 0);
  assert.equal(records.length, 1);
});

test("reports a rejected write without exposing the API response or credentials", async (t) => {
  const records = [];
  const cloudflare = await mockCloudflare(t, records);
  cloudflare.rejectWrites();
  await assert.rejects(cloudflare.playbook(), ({ stdout, stderr }) => {
    assert.match(stdout, /Cloudflare rejected the SVCB record/);
    assert.doesNotMatch(stdout + stderr, new RegExp(key));
    return true;
  });

  records.push(binding("owned", { comment }));
  await assert.rejects(
    cloudflare.playbook({ STATE: "absent" }),
    ({ stdout, stderr }) => {
      assert.match(stdout, /Cannot remove an SPS-managed MCP DNS-AID record/);
      assert.doesNotMatch(stdout + stderr, new RegExp(key));
      return true;
    },
  );
});
