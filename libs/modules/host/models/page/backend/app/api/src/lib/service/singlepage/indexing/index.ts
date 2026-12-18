import { Parser } from "htmlparser2";
import { internationalization } from "@sps/shared-configuration";
import {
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
  IIndexingSubmission,
  IPageUrl,
} from "@sps/host/models/page/sdk/model";

interface IPageReader {
  urls: () => Promise<IPageUrl[]>;
}

interface IDnsResponse {
  Status: number;
  Answer?: { name: string; type: number; data: string }[];
}

export class Service {
  private readonly origin = new URL(NEXT_PUBLIC_HOST_SERVICE_URL);
  private readonly key = process.env.INDEXNOW_KEY;
  constructor(private readonly reader: IPageReader) {}

  async execute(input: IIndexingRequest) {
    switch (input.action) {
      case "check":
        return this.check();
      case "pages":
        return this.pages(input);
      case "submit":
        return this.submit(input.urls);
    }
  }

  private async check(): Promise<IIndexingCheck> {
    const [key, google, bing, yandex] = await Promise.all([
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
    ]);
    return { origin: this.origin.origin, key, dns: { google, bing, yandex } };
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

  private async verifyKey(): Promise<IIndexingCheck["key"]> {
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
    try {
      const response = await fetch(`${this.origin.origin}/${this.key}.txt`, {
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      if (
        response.status !== 200 ||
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

  private async candidates() {
    const pages = await this.reader.urls();
    const languages = internationalization.languages.map(({ code }) => code);
    return sitemapUrls(pages, languages, this.origin.origin).filter(
      (url) =>
        url.length <= 2048 &&
        isHostDocumentPath(new URL(url).pathname.split("/").slice(2)),
    );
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
    const key = await this.verifyKey();
    const result: IIndexingSubmission = { key, submitted: [], skipped: [] };
    if (key !== "verified") return result;
    const eligible = new Set(await this.candidates());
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
      await response.body?.cancel().catch(() => undefined);
    } catch {
      result.status = 0;
    }
    return result;
  }
}
