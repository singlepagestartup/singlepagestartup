import { createHash, randomUUID } from "node:crypto";
import { logger } from "@sps/backend-utils";
import { api as pageApi } from "@sps/host/models/page/sdk/server";
import type {
  IndexingDocument,
  IndexingRepository,
  IIndexingLease,
  IndexingSummary,
} from "../../../repository/indexing";
import { Parser } from "htmlparser2";
import { internationalization } from "@sps/shared-configuration";
import {
  INDEXNOW_BATCH_SIZE,
  INDEXNOW_KEY_PATTERN,
  INDEXING_PAGE_SIZE,
  NEXT_PUBLIC_HOST_SERVICE_URL,
  isHostDocumentPath,
  sitemapUrls,
} from "@sps/shared-utils";
import type {
  IDnsStatus,
  IIndexingCheck,
  IIndexingPages,
  IIndexingRequest,
  IIndexingScan,
  IIndexingSubmission,
  IPageUrl,
} from "@sps/host/models/page/sdk/model";

interface IPageReader {
  repository: (
    origin: string,
  ) => Pick<
    IndexingRepository,
    "state" | "claim" | "documents" | "save" | "release"
  >;
  urls: () => Promise<IPageUrl[]>;
}

const hashVersion = 1;
const readBatchSize = 2;
const leaseHeartbeatMs = 30_000;

function retryAfter(header: string | null = null) {
  const fallback = new Date(Date.now() + 60 * 60 * 1000);
  if (!header) {
    return fallback;
  }
  const delay = /^\d+$/.test(header)
    ? new Date(Date.now() + Number(header) * 1000)
    : new Date(header);
  if (Number.isFinite(delay.getTime()) && delay > fallback) {
    return delay;
  }
  return fallback;
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeys);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : Number(a > b)))
        .map(([key, child]) => [key, sortKeys(child)]),
    );
  }
  return value;
}

function scheduledDay(now = new Date()): string | undefined {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );
  if (Number(values.hour) < 4) {
    return;
  }
  return `${values.year}-${values.month}-${values.day}`;
}

interface IDnsResponse {
  Status: number;
  Answer?: { name: string; type: number; data: string }[];
}

export class Service {
  private readonly origin = new URL(NEXT_PUBLIC_HOST_SERVICE_URL);
  private readonly key = process.env.INDEXNOW_KEY;
  constructor(private readonly reader: IPageReader) {}

  private get repository() {
    return this.reader.repository(this.origin.origin);
  }

  private get deployment() {
    return process.env.NEXT_DEPLOYMENT_ID || undefined;
  }

  private get automatic() {
    return !this.configuration() && Boolean(this.deployment);
  }

  private emptyScan(status: IIndexingScan["status"]): IIndexingScan {
    return {
      status,
      automatic: this.automatic,
      baseline: true,
      total: 0,
      read: 0,
      created: 0,
      changed: 0,
      skipped: 0,
      submitted: 0,
      pending: 0,
      pendingUrls: [],
    };
  }

  private async scanState(): Promise<IIndexingScan> {
    const disabled = Boolean(this.configuration());
    if (disabled) {
      return this.emptyScan("disabled");
    }
    try {
      const { state, pending, paths } = await this.repository.state();
      const base = this.emptyScan("idle");
      const result: IIndexingScan = {
        ...base,
        baseline: !state?.baselined,
        ...state?.summary,
        pending,
        pendingUrls: paths.map((pathname) => this.origin.origin + pathname),
      };
      if (state?.retryAt && state.retryAt > new Date()) {
        result.retryAt = state.retryAt.toISOString();
      }
      if (state?.leaseUntil && state.leaseUntil > new Date()) {
        result.status = "running";
      } else if (result.status === "running") {
        result.status = "failed";
        result.error = "interrupted";
      }
      return result;
    } catch {
      return { ...this.emptyScan("failed"), error: "storage-unavailable" };
    }
  }

  private async fingerprint(url: string): Promise<string | undefined> {
    const pathname = new URL(url).pathname;
    const language = pathname.split("/")[1];
    try {
      const content = await pageApi.content({
        url: pathname,
        signal: AbortSignal.timeout(15_000),
      });
      if (
        !content?.blocks.length ||
        content.language !== language ||
        ("partial" in content && content.partial)
      ) {
        return;
      }
      const seo = await pageApi.resolveSeo({
        url: pathname,
        options: {
          cache: "no-store",
          credentials: "omit",
          redirect: "error",
          signal: AbortSignal.timeout(15_000),
        },
      });
      if (
        seo.metadata?.robots?.index !== true ||
        seo.metadata?.alternates?.canonical !== url
      ) {
        return;
      }
      return createHash("sha256")
        .update(
          JSON.stringify(
            sortKeys({
              blocks: content.blocks,
              title: seo.metadata.title,
              description: seo.metadata.description,
              keywords: seo.metadata.keywords,
              authors: seo.metadata.authors,
              openGraph: seo.metadata.openGraph,
              twitter: seo.metadata.twitter,
            }),
          ),
        )
        .digest("hex");
    } catch {
      return;
    }
  }

  private document(
    pathname: string,
    scanId: string,
    hash: string | undefined,
    previous: IndexingDocument | undefined,
    baseline: boolean,
  ): IndexingDocument {
    const result: IndexingDocument = previous
      ? { ...previous, scanId }
      : {
          pathname,
          scanId,
          observedHash: null,
          referenceHash: null,
          baselinePending: baseline,
        };
    if (hash !== undefined) {
      result.observedHash = hash;
      // An explicit manual submission may be pending before the initial scan.
      const explicitPending =
        previous?.observedHash &&
        previous.observedHash !== previous.referenceHash &&
        !previous.baselinePending;
      if ((baseline && !explicitPending) || result.baselinePending) {
        result.referenceHash = hash;
        result.baselinePending = false;
      }
    }
    return result;
  }

  /** A direct call awaits completion. The administrative action starts the same job in the background. */
  async scan({
    scheduled = false,
    background = false,
  } = {}): Promise<IIndexingScan> {
    const date = scheduled ? scheduledDay() : undefined;
    if (this.configuration() || (scheduled && !this.automatic)) {
      return this.emptyScan("disabled");
    }
    if (scheduled && !date) {
      return this.scanState();
    }
    const lease = await this.repository.claim(hashVersion, date);
    if (!lease) {
      return this.scanState();
    }
    const key = await this.verifyKey(this.deployment);
    if (key !== "verified") {
      await this.repository.release(lease);
      const current = await this.scanState();
      return { ...current, status: "waiting", error: key };
    }
    const summary: IndexingSummary = {
      status: "running",
      baseline: !lease.baselined,
      total: 0,
      read: 0,
      created: 0,
      changed: 0,
      skipped: 0,
      submitted: 0,
    };
    try {
      await this.repository.save(lease, { summary });
    } catch (error) {
      await this.repository.release(lease);
      throw error;
    }
    if (background) {
      void this.runScan(lease, summary, date).catch(() =>
        logger.warn({ event: "indexnow.scan.unavailable" }),
      );
      return this.scanState();
    }
    await this.runScan(lease, summary, date);
    return this.scanState();
  }

  private async runScan(
    lease: IIndexingLease,
    summary: IndexingSummary,
    date?: string,
  ) {
    const scanId = randomUUID();
    try {
      const urls = await this.leasedCandidates(lease);
      if (!urls.length) {
        throw new Error("empty-url-list");
      }
      const eligible = new Set(urls);
      summary.total = urls.length;
      const pending: IndexingDocument[] = [];
      for (let offset = 0; offset < urls.length; offset += readBatchSize) {
        await this.repository.save(lease);
        const batch = urls.slice(offset, offset + readBatchSize);
        const paths = batch.map((url) => new URL(url).pathname);
        const previous = new Map(
          (await this.repository.documents(paths)).map((document) => [
            document.pathname,
            document,
          ]),
        );
        const hashes = await Promise.all(
          batch.map((url) => this.fingerprint(url)),
        );
        const documents: IndexingDocument[] = [];
        for (const [index, path] of paths.entries()) {
          const old = previous.get(path);
          const hash = hashes[index];
          const document = this.document(
            path,
            scanId,
            hash,
            old,
            summary.baseline,
          );
          documents.push(document);
          if (!hash) {
            summary.skipped++;
            continue;
          }
          summary.read++;
          if (!summary.baseline && !old?.baselinePending) {
            if (!old?.observedHash) {
              summary.created++;
            } else if (old.observedHash !== hash) {
              summary.changed++;
            }
          }
          if (hash !== document.referenceHash) {
            pending.push(document);
          }
        }
        await this.repository.save(lease, { documents, summary });
      }
      if (
        date &&
        !summary.baseline &&
        (!lease.retryAt || lease.retryAt <= new Date())
      ) {
        for (
          let offset = 0;
          offset < pending.length;
          offset += INDEXNOW_BATCH_SIZE
        ) {
          await this.repository.save(lease);
          const key = await this.verifyKey(this.deployment);
          if (key !== "verified") {
            summary.error = key;
            break;
          }
          const batch = pending.slice(offset, offset + INDEXNOW_BATCH_SIZE);
          // If the process dies after POST, another process waits before retrying.
          await this.repository.save(lease, {
            retryAt: retryAfter(),
          });
          const result = await this.send(
            batch.map(({ pathname }) => this.origin.origin + pathname),
            eligible,
          );
          summary.skipped += result.skipped.length;
          if (result.status === 200 || result.status === 202) {
            const accepted = new Set(result.submitted);
            const documents = batch
              .filter(({ pathname }) =>
                accepted.has(this.origin.origin + pathname),
              )
              .map((document) => ({
                ...document,
                referenceHash: document.observedHash,
              }));
            summary.submitted += documents.length;
            await this.repository.save(lease, {
              documents,
              summary,
              retryAt: null,
            });
          } else if (result.status !== undefined) {
            summary.error = `indexnow-${result.status}`;
            await this.repository.save(lease, {
              summary,
              retryAt: result.retryDeadline ?? retryAfter(),
            });
            break;
          } else {
            await this.repository.save(lease, { retryAt: null });
          }
        }
      } else if (date && !summary.baseline && pending.length) {
        summary.error = "indexnow-retry-after";
      }
      summary.status = "complete";
      summary.completedAt = new Date().toISOString();
      await this.repository.save(lease, {
        summary,
        completed: { scanId, scheduledDate: date },
      });
      logger.info({
        event: "indexnow.scan.complete",
        host: this.origin.hostname,
        ...summary,
      });
    } catch (error) {
      summary.status = "failed";
      summary.error =
        error instanceof Error && error.message === "empty-url-list"
          ? error.message
          : "scan-unavailable";
      await this.repository.save(lease, { summary });
      logger.warn({
        event: "indexnow.scan.failed",
        host: this.origin.hostname,
        error: summary.error,
      });
    } finally {
      await this.repository.release(lease);
    }
  }

  async execute(input: IIndexingRequest) {
    switch (input.action) {
      case "check":
        return this.check();
      case "scan":
        return this.scan({ background: true });
      case "pages":
        return this.pages(input);
      case "submit":
        return this.submit(input.urls);
    }
  }

  private async check(): Promise<IIndexingCheck> {
    const [key, google, bing, yandex, scan] = await Promise.all([
      this.verifyKey(),
      this.dns(
        process.env.GOOGLE_SEARCH_CONSOLE_TXT_NAME,
        process.env.GOOGLE_SEARCH_CONSOLE_TXT_VALUE,
        16,
      ),
      this.dns(
        process.env.BING_WEBMASTER_CNAME_NAME,
        process.env.BING_WEBMASTER_CNAME_TARGET,
        5,
      ),
      this.dns(
        process.env.YANDEX_WEBMASTER_TXT_NAME,
        process.env.YANDEX_WEBMASTER_TXT_VALUE,
        16,
      ),
      this.scanState(),
    ]);
    return {
      origin: this.origin.origin,
      key,
      dns: { google, bing, yandex },
      scan,
    };
  }

  private async dns(
    record: string | undefined,
    value: string | undefined,
    type: 5 | 16,
  ): Promise<IDnsStatus> {
    if (!record && !value) return "unconfigured";
    if (!record || !value) return "incomplete";
    const name = record.toLowerCase().replace(/\.$/, "");
    const url = new URL("https://dns.google/resolve");
    url.searchParams.set("type", String(type));
    url.searchParams.set("name", name);
    try {
      const response = await fetch(url.href, {
        redirect: "error",
        signal: AbortSignal.timeout(4000),
      });
      if (!response.ok) return "unavailable";
      const result = (await response.json()) as IDnsResponse;
      if (result.Status === 3) return "missing";
      if (result.Status !== 0) return "unavailable";
      const match = result.Answer?.some((answer) => {
        if (
          answer.type !== type ||
          answer.name.toLowerCase().replace(/\.$/, "") !== name
        )
          return false;
        if (type === 5)
          return (
            answer.data.toLowerCase().replace(/\.$/, "") ===
            value.toLowerCase().replace(/\.$/, "")
          );
        return answer.data === value || answer.data === `"${value}"`;
      });
      return match ? "found" : "missing";
    } catch {
      return "unavailable";
    }
  }

  private configuration(): IIndexingCheck["key"] | undefined {
    if (
      process.env.INDEXNOW_ENABLED !== "true" ||
      this.origin.protocol !== "https:" ||
      this.origin.port ||
      this.origin.username ||
      this.origin.password
    )
      return "disabled";
    if (!this.key) return "unconfigured";
    if (!INDEXNOW_KEY_PATTERN.test(this.key)) return "invalid";
    return undefined;
  }

  private async verifyKey(deployment?: string): Promise<IIndexingCheck["key"]> {
    const error = this.configuration();
    if (error) return error;
    try {
      const response = await fetch(`${this.origin.origin}/${this.key}.txt`, {
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      if (
        response.status !== 200 ||
        (deployment &&
          response.headers.get("x-sps-deployment") !== deployment) ||
        !/^text\/plain(?:;|$)/i.test(response.headers.get("content-type") ?? "")
      ) {
        await response.body?.cancel();
        return "unavailable";
      }
      return (await response.text()) === this.key ? "verified" : "invalid";
    } catch {
      return "unavailable";
    }
  }

  private localized(pages: { url: string | string[]; variant?: string }[]) {
    const languages = internationalization.languages.map(({ code }) => code);
    return sitemapUrls(pages, languages, this.origin.origin).filter(
      (url) =>
        url.length <= 2048 &&
        isHostDocumentPath(new URL(url).pathname.split("/").slice(2)),
    );
  }

  private async candidates() {
    return this.localized(await this.reader.urls());
  }

  // Route enumeration may take longer than a lease on a large installation.
  // Wait for any in-flight renewal before proceeding to the fenced writes.
  private async leasedCandidates(lease: IIndexingLease) {
    await this.repository.save(lease);
    let renewal: Promise<void> | undefined;
    let renewalFailed = false;
    const timer = setInterval(() => {
      if (renewal || renewalFailed) {
        return;
      }
      renewal = this.repository
        .save(lease)
        .catch(() => {
          renewalFailed = true;
        })
        .finally(() => {
          renewal = undefined;
        });
    }, leaseHeartbeatMs);
    timer.unref();
    let urls: string[];
    try {
      urls = await this.candidates();
    } finally {
      clearInterval(timer);
      await renewal;
    }
    if (renewalFailed) {
      throw new Error("IndexNow lease renewal failed");
    }
    await this.repository.save(lease);
    return urls;
  }

  private async pages({
    query,
    offset,
  }: Extract<IIndexingRequest, { action: "pages" }>): Promise<IIndexingPages> {
    const urls = await this.candidates();
    const term = query.trim().toLowerCase();
    const filtered = term
      ? urls.filter((url) => url.toLowerCase().includes(term))
      : urls;
    return {
      urls: filtered.slice(offset, offset + INDEXING_PAGE_SIZE),
      total: filtered.length,
    };
  }

  /** Only called with a canonical URL regenerated from the current Page routes. */
  private async inspect(
    url: string,
  ): Promise<IIndexingSubmission["skipped"][number]["reason"] | undefined> {
    try {
      const response = await fetch(url, {
        redirect: "manual",
        cache: "no-store",
        headers: { Accept: "text/html" },
        signal: AbortSignal.timeout(5000),
      });
      if (
        response.status !== 200 ||
        !/^text\/html(?:;|$)/i.test(
          response.headers.get("content-type") ?? "",
        ) ||
        !response.body
      ) {
        await response.body?.cancel();
        return "unavailable";
      }
      const blocked = /\b(noindex|none)\b/i;
      let noindex = blocked.test(response.headers.get("x-robots-tag") ?? "");
      const canonicals: string[] = [];
      const parser = new Parser({
        onopentag(name, attributes) {
          if (
            name === "meta" &&
            /^(robots|bingbot|yandex|yandexbot)$/i.test(
              attributes.name ?? "",
            ) &&
            blocked.test(attributes.content ?? "")
          )
            noindex = true;
          if (name === "link" && /\bcanonical\b/i.test(attributes.rel ?? ""))
            canonicals.push(attributes.href ?? "");
        },
      });
      const decoder = new TextDecoder();
      const reader = response.body.getReader();
      let bytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 4 * 1024 * 1024) {
          await reader.cancel();
          return "unavailable";
        }
        parser.write(decoder.decode(value, { stream: true }));
      }
      parser.end(decoder.decode());
      if (noindex) return "noindex";
      if (canonicals.length !== 1 || canonicals[0] !== url) return "canonical";
      return undefined;
    } catch {
      return "unavailable";
    }
  }

  private async submit(urls: string[]): Promise<IIndexingSubmission> {
    const key = await this.verifyKey(this.deployment);
    const result: IIndexingSubmission = { key, submitted: [], skipped: [] };
    if (key !== "verified") {
      return result;
    }
    const lease = await this.repository.claim(hashVersion);
    if (!lease) {
      return { ...result, busy: true };
    }
    try {
      if (lease.retryAt && lease.retryAt > new Date()) {
        return { ...result, retryAt: lease.retryAt.toISOString() };
      }
      const eligible = new Set(await this.leasedCandidates(lease));
      const documents: IndexingDocument[] = [];
      const scanId = randomUUID();
      const selected = [...new Set(urls)];
      for (let offset = 0; offset < selected.length; offset += readBatchSize) {
        await this.repository.save(lease);
        const batch = selected.slice(offset, offset + readBatchSize);
        const paths = batch
          .filter((url) => eligible.has(url))
          .map((url) => new URL(url).pathname);
        const previous = new Map(
          (await this.repository.documents(paths)).map((document) => [
            document.pathname,
            document,
          ]),
        );
        const hashes = await Promise.all(
          batch.map((url) =>
            eligible.has(url) ? this.fingerprint(url) : undefined,
          ),
        );
        for (const [index, url] of batch.entries()) {
          const hash = hashes[index];
          if (!hash || !eligible.has(url)) {
            result.skipped.push({
              url,
              reason: eligible.has(url) ? "unavailable" : "excluded",
            });
            continue;
          }
          const pathname = new URL(url).pathname;
          const old = previous.get(pathname);
          const document: IndexingDocument = old
            ? { ...old, observedHash: hash, baselinePending: false }
            : {
                pathname,
                observedHash: hash,
                referenceHash: null,
                baselinePending: false,
                scanId,
              };
          documents.push(document);
        }
      }
      if (!documents.length) {
        return result;
      }
      await this.repository.save(lease, { documents });
      const checkedKey = await this.verifyKey(this.deployment);
      if (checkedKey !== "verified") {
        return { ...result, key: checkedKey };
      }
      await this.repository.save(lease, {
        retryAt: retryAfter(),
      });
      const sent = await this.send(
        documents.map(({ pathname }) => this.origin.origin + pathname),
        eligible,
      );
      result.skipped.push(...sent.skipped);
      result.submitted = sent.submitted;
      result.status = sent.status;
      if (sent.status === 200 || sent.status === 202) {
        const accepted = new Set(result.submitted);
        await this.repository.save(lease, {
          documents: documents
            .filter(({ pathname }) =>
              accepted.has(this.origin.origin + pathname),
            )
            .map((document) => ({
              ...document,
              referenceHash: document.observedHash,
            })),
          retryAt: null,
        });
      } else if (sent.status !== undefined) {
        const deadline = sent.retryDeadline ?? retryAfter();
        await this.repository.save(lease, { retryAt: deadline });
        result.retryAt = deadline.toISOString();
      } else {
        await this.repository.save(lease, { retryAt: lease.retryAt });
      }
      return result;
    } finally {
      await this.repository.release(lease);
    }
  }

  private async send(
    urls: string[],
    eligible: Set<string>,
  ): Promise<IIndexingSubmission & { retryDeadline?: Date }> {
    const result: IIndexingSubmission & { retryDeadline?: Date } = {
      key: "verified",
      submitted: [],
      skipped: [],
    };
    const selected = [...new Set(urls)];
    const checks = await Promise.all(
      selected.map((url) =>
        eligible.has(url) ? this.inspect(url) : ("excluded" as const),
      ),
    );
    for (const [index, url] of selected.entries()) {
      const reason = checks[index];
      if (reason) result.skipped.push({ url, reason });
      else result.submitted.push(url);
    }
    if (!result.submitted.length) return result;
    try {
      const response = await fetch("https://api.indexnow.org/indexnow", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(6000),
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          host: this.origin.hostname,
          key: this.key,
          keyLocation: `${this.origin.origin}/${this.key}.txt`,
          urlList: result.submitted,
        }),
      });
      result.status = response.status;
      if (response.status === 429) {
        result.retryDeadline = retryAfter(response.headers.get("Retry-After"));
        logger.warn({
          event: "indexnow.retry-deferred",
          host: this.origin.hostname,
          status: response.status,
          retryAt: result.retryDeadline.toISOString(),
        });
      }
      await response.body?.cancel().catch(() => undefined);
    } catch {
      result.status = 0;
    }
    return result;
  }
}
