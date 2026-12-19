import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

async function ready(request, url, deployment) {
  try {
    const response = await request(url, {
      method: "GET",
      headers: { "X-SPS-Deployment-Probe": "1", "Cache-Control": "no-store" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    await response.body?.cancel();
    return (
      response.status === 200 &&
      response.headers.get("X-SPS-Deployment") === deployment
    );
  } catch {
    return false;
  }
}

// Swarm starts the replacement before retiring the old container. Wait for
// both the local listener and the address that Agent uses to reach Host.
export async function warmHost(env, request = fetch, wait = sleep) {
  const {
    NEXT_DEPLOYMENT_ID: deployment,
    API_SERVICE_URL: api,
    RBAC_SECRET_KEY: secret,
  } = env;
  if (!deployment || !api || !secret) return "skipped";
  const host = env.HOST_SERVICE_URL || "http://host:3000";
  const health = new URL("/api/rbac/subjects/authentication/me", api);
  const target = new URL("/api/agent/agents/host-module-page-cache", api);
  for (let attempt = 0; attempt < 60; attempt++) {
    if (
      (await ready(request, "http://127.0.0.1:3000/robots.txt", deployment)) &&
      (await ready(request, new URL("/robots.txt", host), deployment)) &&
      (await ready(request, health, deployment))
    ) {
      // A lost response does not imply the Agent stopped. Never replay a POST.
      const response = await request(target, {
        method: "POST",
        headers: { "X-RBAC-SECRET-KEY": secret },
        redirect: "error",
        signal: AbortSignal.timeout(30 * 60 * 1000),
      });
      if (!response.ok) {
        await response.body?.cancel();
        return `agent-http-${response.status}`;
      }
      return (await response.json())?.data?.ok === true
        ? "finished"
        : "incomplete";
    }
    await wait(10000);
  }
  return "readiness-timeout";
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const result = await warmHost(process.env).catch(() => "request-failed");
  const log = result === "finished" ? console.info : console.warn;
  log(`[host] Page cache warmup: ${result}`);
}
