import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

export interface ICapturedEmail {
  to: string;
  subject: string;
  html: string;
}

// Exercise the SES SDK and the actual MIME body without contacting a mailbox.
function inbox(messages: ICapturedEmail[]) {
  return Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const fields = new URLSearchParams(await request.text());
      const action = fields.get("Action");
      let result: string;
      if (action === "GetSendQuota") {
        result =
          "<Max24HourSend>1000</Max24HourSend><MaxSendRate>100</MaxSendRate><SentLast24Hours>0</SentLast24Hours>";
      } else if (action === "SendRawEmail") {
        const mime = Buffer.from(
          fields.get("RawMessage.Data") ?? "",
          "base64",
        ).toString();
        const to = /^To: (.+)$/m.exec(mime)?.[1];
        const subject = /^Subject: (.+)$/m.exec(mime)?.[1];
        const boundary = /boundary="([^"]+)"/.exec(mime)?.[1];
        const html =
          boundary &&
          mime
            .split("--" + boundary)
            .find((part) => /Content-Type: text\/html/i.test(part))
            ?.split("\r\n\r\n")
            .slice(1)
            .join("\r\n\r\n")
            .trim();
        if (!to || !subject || !html)
          return new Response("Invalid email", { status: 400 });
        messages.push({ to, subject, html });
        result = "<MessageId>" + randomUUID() + "</MessageId>";
      } else return new Response("Unexpected SES action", { status: 400 });
      return new Response(
        `<${action}Response xmlns="http://ses.amazonaws.com/doc/2010-12-01/"><${action}Result>${result}</${action}Result></${action}Response>`,
        { headers: { "Content-Type": "text/xml" } },
      );
    },
  });
}

async function freePort(port: number) {
  await new Promise<void>((resolve, reject) => {
    const listener = createServer();
    listener.once("error", reject);
    listener.listen(port, "127.0.0.1", () => listener.close(() => resolve()));
  });
}

export async function startBrowserServers({
  mcpUrl,
  liveMcp = false,
}: { mcpUrl?: string; liveMcp?: boolean } = {}) {
  if (
    !["localhost", "127.0.0.1"].includes(process.env.DATABASE_HOST ?? "") ||
    !process.env.RBAC_SECRET_KEY
  ) {
    throw new Error("Run with the local apps/api/.env development database");
  }
  const hostPort = Number(process.env.SPS_BROWSER_HOST_PORT ?? 3100);
  const apiPort = Number(process.env.SPS_BROWSER_API_PORT ?? 4100);
  if (
    hostPort === apiPort ||
    [hostPort, apiPort].some(
      (port) => !Number.isInteger(port) || port < 1 || port > 65535,
    )
  ) {
    throw new Error(
      "Choose two distinct browser test ports between 1 and 65535",
    );
  }
  await Promise.all([freePort(hostPort), freePort(apiPort)]);
  const mcpPort = Number(process.env.BROWSER_MCP_PORT ?? 4101);
  const mcpBase = "http://127.0.0.1:" + mcpPort;
  if (liveMcp) {
    if (mcpUrl || mcpPort === hostPort || mcpPort === apiPort)
      throw new Error("Choose a dedicated MCP port");
    await freePort(mcpPort);
    mcpUrl = mcpBase + "/mcp";
  }
  const messages: ICapturedEmail[] = [];
  const ses = inbox(messages);
  const host = `http://127.0.0.1:${hostPort}`;
  const api = `http://127.0.0.1:${apiPort}`;
  const env = {
    ...process.env,
    ...(mcpUrl ? { MCP_SERVICE_URL: mcpUrl } : {}),
    NODE_ENV: "development",
    NEXT_TELEMETRY_DISABLED: "1",
    SPS_HOST_DIST_DIR: ".next/browser-tests",
    API_CORS_ALLOWED_ORIGINS: host,
    NEXT_PUBLIC_HOST_SERVICE_URL: host,
    HOST_SERVICE_URL: host,
    HOST_SERVICE_REVALIDATION_SECRET: randomUUID(),
    API_SERVICE_PORT: String(apiPort),
    API_SERVICE_BIND_HOST: "127.0.0.1",
    API_SERVICE_URL: api,
    NEXT_PUBLIC_API_SERVICE_URL: api,
    NEXT_PUBLIC_API_SERVICE_WS_URL: `ws://127.0.0.1:${apiPort}`,
    ALLOWED_BILLING_SERVICE_PROVIDERS: "dummy",
    AWS_ENDPOINT_URL_SES: ses.url.origin,
    AWS_REGION: "us-test-1",
    AWS_ACCESS_KEY_ID: "local-test",
    AWS_SECRET_ACCESS_KEY: "local-test",
    AWS_SES_FROM_EMAIL: "sender@example.test",
    TELEGRAM_SERVICE_BOT_TOKEN: "",
    BUG_SERVICE_TELEGRAM_BOT_TOKEN: "",
    BUG_SERVICE_TELEGRAM_CHAT_ID: "",
    BUG_SERVICE_PROJECT: "",
  };
  const servers: Bun.Subprocess[] = [];
  async function stop() {
    for (const server of servers) if (server.exitCode === null) server.kill();
    await Promise.all(servers.map((server) => server.exited));
    await ses.stop(true);
  }
  try {
    if (liveMcp) {
      servers.push(
        Bun.spawn([process.execPath, "http.ts"], {
          cwd: "apps/mcp",
          env: {
            ...env,
            MCP_SERVICE_HTTP_HOST: "127.0.0.1",
            MCP_SERVICE_HTTP_PORT: String(mcpPort),
            MCP_SERVICE_PUBLIC_BASE_URL: mcpBase,
            MCP_SERVICE_PUBLIC_URL: mcpUrl,
          },
          stdout: "ignore",
          stderr: "inherit",
        }),
      );
    }
    servers.push(
      Bun.spawn([process.execPath, "server.ts"], {
        cwd: "apps/api",
        env,
        stdout: "ignore",
        stderr: "inherit",
      }),
    );
    servers.push(
      Bun.spawn(
        [
          "node",
          resolve("node_modules/next/dist/bin/next"),
          "dev",
          "--turbopack",
          "-H",
          "127.0.0.1",
          "-p",
          String(hostPort),
        ],
        {
          cwd: "apps/host",
          env: { ...env, NODE_OPTIONS: "--no-experimental-webstorage" },
          stdout: "inherit",
          stderr: "inherit",
        },
      ),
    );
    for (let count = 0; count < 90; count++) {
      if (servers.some((server) => server.exitCode !== null))
        throw new Error("Test server exited during startup");
      if (
        await fetch(api + "/api/host/pages?limit=1", {
          signal: AbortSignal.timeout(2000),
        }).then(
          (r) => r.ok,
          () => false,
        )
      ) {
        const response = await fetch(host + "/ru/ecommerce", {
          signal: AbortSignal.timeout(180000),
        });
        if (!response.ok) throw new Error("Host returned " + response.status);
        // Compile the dev routes before checkout starts its provider timeouts.
        for (const route of [
          "/api/image-generator/image.png",
          "/api/email-generator/index.html",
          "/api/telegram-generator",
        ]) {
          const ready = await fetch(host + route, {
            method: "OPTIONS",
            signal: AbortSignal.timeout(90000),
          });
          if (!ready.ok) throw new Error(route + " returned " + ready.status);
        }
        return { host, api, messages, stop };
      }
      await delay(500);
    }
    throw new Error("Test API did not start");
  } catch (error) {
    await stop();
    throw error;
  }
}
