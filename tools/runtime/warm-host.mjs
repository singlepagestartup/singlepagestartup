import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { Agent, fetch } from "undici";

const warmupTimeoutMs = 30 * 60 * 1000;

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
  // The replacement API can spend an hour applying and seeding repositories.
  // Only this background job polls. Host serves requests throughout startup.
  for (let attempt = 0; attempt < 390; attempt++) {
    if (
      (await ready(request, "http://127.0.0.1:3000/robots.txt", deployment)) &&
      (await ready(request, new URL("/robots.txt", host), deployment)) &&
      (await ready(request, health, deployment))
    ) {
      // A lost response does not imply the Agent stopped. Never replay an
      // ambiguous POST.
      // Agent sends headers only after the crawl. The default HTTP client
      // would close the connection after five minutes despite the longer signal.
      const dispatcher = new Agent({
        headersTimeout: warmupTimeoutMs,
        bodyTimeout: warmupTimeoutMs,
      });
      const signal = AbortSignal.timeout(warmupTimeoutMs);
      try {
        const response = await request(target, {
          method: "POST",
          headers: { "X-RBAC-SECRET-KEY": secret },
          redirect: "error",
          dispatcher,
          signal,
        });
        // A scheduled visit can own the agent during a rollout. Only retry
        // when the API confirms that this deployment's crawl never started.
        if (response.status === 409) {
          const result = await response.json().catch(() => undefined);
          if (result?.data?.stopped !== "running") return "agent-http-409";
          await wait(10000);
          continue;
        }
        if (!response.ok) {
          await response.body?.cancel();
          return `agent-http-${response.status}`;
        }
        return (await response.json())?.data?.ok === true
          ? "finished"
          : "incomplete";
      } catch (error) {
        if (
          signal.aborted ||
          error?.cause?.code === "UND_ERR_HEADERS_TIMEOUT" ||
          error?.cause?.code === "UND_ERR_BODY_TIMEOUT"
        ) {
          return "agent-timeout";
        }
        throw error;
      } finally {
        await dispatcher.destroy();
      }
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
