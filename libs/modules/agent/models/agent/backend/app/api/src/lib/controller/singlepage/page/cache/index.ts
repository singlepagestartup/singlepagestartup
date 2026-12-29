import {
  AGENT_PAGE_CACHE_MAX_CONSECUTIVE_FAILURES,
  AGENT_PAGE_CACHE_SUPERSEDE_CHECK_INTERVAL_IN_MILLISECONDS,
  HOST_SERVICE_URL,
  NEXT_PUBLIC_HOST_SERVICE_URL,
  RBAC_SECRET_KEY,
  READ_ONLY_OPERATION_CONTEXT_KEY,
  SEO_SITEMAP_MAX_BYTES,
} from "@sps/shared-utils";
import { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { Service } from "../../../../service";
import {
  getHttpErrorType,
  logger,
  requestHostRevalidation,
} from "@sps/backend-utils";
import { internationalization } from "@sps/shared-configuration";
import { runIdHeader } from "@sps/agent/models/agent/sdk/model";

export type IPageCacheStopReason = "superseded" | "failures";

type ITechnicalPage = "robots" | "sitemap" | "sitemap-part";

export class Handler {
  private static activeRuns = 0;
  private static directRun = false;
  service: Service;
  protected supersedeCheckedAt = 0;

  constructor(service: Service) {
    this.service = service;
  }

  async execute(c: Context, next: any): Promise<Response> {
    c.set(READ_ONLY_OPERATION_CONTEXT_KEY, true);
    const runId = c.req.header(runIdHeader);
    // Scheduled successors may supersede a scheduled owner through AgentRun.
    // A direct deployment request has no scheduler lease to supersede.
    if (Handler.directRun || (!runId && Handler.activeRuns > 0)) {
      return c.json({ data: { ok: false, stopped: "running" } }, 409);
    }

    Handler.activeRuns += 1;
    if (!runId) Handler.directRun = true;
    try {
      if (!RBAC_SECRET_KEY) {
        throw new Error("Configuration error. RBAC_SECRET_KEY not set");
      }

      logger.info("Host module page cache started");

      const slug = c.req.path.replace(/\/+$/, "").split("/").pop() || "";

      this.supersedeCheckedAt = Date.now();

      const hostServiceUrl = HOST_SERVICE_URL.replace(/\/+$/, "");

      let consecutiveFailures = 0;
      let technicalFailed = false;
      let stopped: IPageCacheStopReason | undefined;

      const visit = async (pathname: string, technical?: ITechnicalPage) => {
        if (stopped) {
          return [];
        }
        if (await this.isRunSuperseded({ slug, runId })) {
          stopped = "superseded";
          return [];
        }

        const path = technical
          ? new URL(pathname, hostServiceUrl).href
          : `${hostServiceUrl}${pathname}`;

        try {
          let parts: number[] = [];
          if (technical) {
            parts = await this.fetchTechnicalPage(path, technical);
          } else {
            // A deployment forces the new release. Scheduled reads let Host
            // reuse fresh entries and regenerate missing or expired paths.
            if (!runId) await this.revalidatePage(pathname);

            const response = await this.fetchPage(path);
            if (response.body) {
              await this.drainPageBody(response.body);
            }
          }

          consecutiveFailures = 0;
          return parts;
        } catch (err) {
          consecutiveFailures += 1;
          if (technical) {
            technicalFailed = true;
          }

          logger.error(path + " - Failed to fetch page", {
            page: path,
            error: err,
          });

          if (
            consecutiveFailures >= AGENT_PAGE_CACHE_MAX_CONSECUTIVE_FAILURES
          ) {
            stopped = "failures";
          }

          return [];
        }
      };

      // Warm the public technical routes before HTML path revalidation.
      await visit("/robots.txt", "robots");
      const sitemapParts = await visit("/sitemap.xml", "sitemap");
      for (const part of sitemapParts) {
        if (stopped) {
          break;
        }
        await visit(`/sitemap.xml?part=${part}`, "sitemap-part");
      }

      if (!stopped) {
        const urls = await this.service.modules.host.page.urls();
        for (const url of urls ?? []) {
          if (stopped) {
            break;
          }
          const urlPath = url.url.replace(/^\/+|\/+$/g, "");
          if (urlPath === "robots.txt" || urlPath === "sitemap.xml") {
            continue;
          }

          for (const language of internationalization.languages) {
            if (stopped) {
              break;
            }
            if (url.languages && !url.languages.includes(language.code)) {
              continue;
            }
            const pathname = `/${[language.code, urlPath].filter(Boolean).join("/")}`;
            await visit(pathname);
          }
        }
      }

      if (stopped) {
        logger.info("Host module page cache stopped", {
          reason: stopped,
          slug,
          runId,
        });

        return c.json(
          { data: { ok: false, stopped } },
          stopped === "failures" ? 502 : 409,
        );
      }

      if (technicalFailed) {
        logger.info(
          "Host module page cache finished with technical page failures",
        );
        return c.json({ data: { ok: false, technicalFailed: true } }, 502);
      }

      logger.info("Host module page cache finished");

      return c.json({ data: { ok: true } });
    } catch (error: any) {
      const { status, message, details } = getHttpErrorType(error);

      throw new HTTPException(status, { message, cause: details });
    } finally {
      Handler.activeRuns -= 1;
      if (!runId) Handler.directRun = false;
    }
  }

  /**
   * A run that no longer owns its slug keeps loading Host for nothing, so the
   * marker is re-read between URLs, at most once per check interval.
   */
  async isRunSuperseded(props: {
    slug: string;
    runId?: string;
  }): Promise<boolean> {
    if (!props.runId) {
      return false;
    }

    const now = Date.now();

    if (
      now - this.supersedeCheckedAt <
      AGENT_PAGE_CACHE_SUPERSEDE_CHECK_INTERVAL_IN_MILLISECONDS
    ) {
      return false;
    }

    this.supersedeCheckedAt = now;

    try {
      return await this.service.agentRun.isRunSuperseded({
        slug: props.slug,
        runId: props.runId,
      });
    } catch (error) {
      logger.error("Internal error. Failed to read the agent run marker", {
        error,
      });

      return false;
    }
  }

  async revalidatePage(path: string) {
    await requestHostRevalidation({ path });
  }

  protected async fetchPage(
    path: string,
    timeoutMs = 60_000,
  ): Promise<Response> {
    const response = await fetch(path, {
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      void response.body?.cancel().catch(() => undefined);
      throw new Error("Internal error. Failed to fetch page");
    }
    return response;
  }

  protected async fetchTechnicalPage(
    path: string,
    technical: ITechnicalPage,
  ): Promise<number[]> {
    const response = await this.fetchPage(
      path,
      technical === "robots" ? 60_000 : 120_000,
    );
    const expectedType =
      technical === "robots" ? "text/plain" : "application/xml";
    const contentType = response.headers
      .get("content-type")
      ?.split(";")[0]
      .trim()
      .toLowerCase();

    if (contentType !== expectedType || !response.body) {
      void response.body?.cancel().catch(() => undefined);
      throw new Error("Internal error. Invalid technical page response");
    }

    const maxBytes =
      technical === "robots" ? 512 * 1024 : SEO_SITEMAP_MAX_BYTES;
    const { text, size } = await this.drainPageBody(response.body, {
      maxBytes,
      collectText: technical === "sitemap",
    });

    if (!size) {
      throw new Error("Internal error. Empty technical page");
    }
    if (technical === "sitemap") {
      return this.sitemapParts(text);
    }
    return [];
  }

  protected async drainPageBody(
    body: ReadableStream<Uint8Array>,
    props?: { maxBytes?: number; collectText?: boolean },
  ) {
    const decoder = props?.collectText ? new TextDecoder() : undefined;
    let text = "";
    let size = 0;
    const reader = body.getReader();

    try {
      let chunk = await reader.read();
      while (!chunk.done) {
        size += chunk.value.byteLength;
        if (props?.maxBytes !== undefined && size > props.maxBytes) {
          throw new Error("Internal error. Technical page exceeds size limit");
        }
        if (decoder) {
          text += decoder.decode(chunk.value, { stream: true });
        }
        chunk = await reader.read();
      }
    } catch (error) {
      void reader.cancel().catch(() => undefined);
      throw error;
    } finally {
      reader.releaseLock();
    }

    if (decoder) {
      text += decoder.decode();
    }
    return { text, size };
  }

  protected sitemapParts(xml: string): number[] {
    const root =
      /^\s*(?:<\?xml[^?]*\?>\s*)?<(urlset|sitemapindex)(?:\s[^>]*)?>/.exec(xml);
    if (!root || !xml.trimEnd().endsWith(`</${root[1]}>`)) {
      throw new Error("Internal error. Invalid sitemap document");
    }
    if (root[1] !== "sitemapindex") {
      return [];
    }

    // The sitemap advertises public URLs. Reconstruct only the part numbers
    // for the internal Host URL, with no redirects or arbitrary target paths.
    const prefix =
      new URL("/sitemap.xml", NEXT_PUBLIC_HOST_SERVICE_URL).href + "?part=";
    const parts = new Set<number>();
    for (const [, location] of xml.matchAll(
      /<sitemap>\s*<loc>([^<]+)<\/loc>\s*<\/sitemap>/g,
    )) {
      if (!location.startsWith(prefix)) {
        continue;
      }
      const part = location.slice(prefix.length);
      if (!/^[1-9]\d*$/.test(part)) {
        continue;
      }
      const number = Number(part);
      if (number <= 100) {
        parts.add(number);
      }
    }
    if (!parts.size) {
      throw new Error("Internal error. Sitemap index has no local parts");
    }
    return [...parts];
  }
}
