import { after } from "next/server";
import { setTimeout as delay } from "node:timers/promises";
import { internationalization } from "@sps/shared-configuration";
import { api as pageApi } from "@sps/host/models/page/sdk/server";
import type { IPageContentBlock } from "@sps/host/models/page/sdk/model";
import {
  getSeoCanonicalUrl,
  isHostDocumentPath,
  isSeoIndexablePage,
  NEXT_PUBLIC_HOST_SERVICE_URL,
} from "@sps/shared-utils";

const refreshIntervalMs = 30_000;
const catalogueLifetimeMs = 5 * 60_000;
const documentLifetimeMs = 10 * 60_000;
const refreshDurationMs = 40_000;
const readsPerBatch = 8;
const readsPerRefresh = 128;
const maxHits = 5;
const maxConcurrentSearches = 4;
const indexedCharacters = 4_000;
const titleLength = 120;
const snippetLength = 240;

interface ICandidate {
  canonical: string;
  pathname: string;
  language: string;
  checkedAt?: number;
}

interface IDocument extends ICandidate {
  title: string;
  passages: string[];
  terms: Set<string>;
  titleTerms: Set<string>;
  pathTerms: Set<string>;
}

interface ICatalogue {
  candidates: ICandidate[];
  offset: number;
  expiresAt: number;
}

interface ISearchHit {
  url: string;
  title: string;
  snippet: string;
  score: number;
}

interface ISearchResults {
  hits: ISearchHit[];
  partial: boolean;
}

const configuredLimit = Number(
  process.env.HOST_AGENT_SEARCH_MAX_DOCUMENTS ?? 512,
);
const indexLimit = Number.isSafeInteger(configuredLimit)
  ? Math.max(8, Math.min(configuredLimit, 4096))
  : 512;
const documents = new Map<string, IDocument>();
let catalogue: ICatalogue | undefined;
let seeded = false;
let seedInProgress: Promise<IDocument[]> | undefined;
let nextSeedAt = 0;
let passedCatalogue = false;
let evicted = false;
let refreshInProgress = false;
let nextRefreshAt = 0;
let searchesInProgress = 0;

export function words(text: string) {
  const parsed = text
    .normalize("NFKC")
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu);
  return [...new Set(parsed ?? [])];
}

function foldBlocks(blocks: IPageContentBlock[]) {
  let title = "";
  let remaining = indexedCharacters;
  const passages: string[] = [];

  function collect(items: IPageContentBlock[]) {
    for (const item of items) {
      if (remaining <= 0) {
        break;
      }
      if (item.type === "list") {
        for (const listItem of item.items) {
          collect(listItem);
        }
      } else if (item.type !== "link") {
        const text = item.text.replace(/\s+/g, " ").trim().slice(0, remaining);
        if (text) {
          if (!title && item.type === "heading") {
            title = text.slice(0, titleLength);
          }
          passages.push(text);
          remaining -= text.length;
        }
      }
    }
  }

  collect(blocks);
  return { title: title || passages[0]?.slice(0, titleLength), passages };
}

function makeCandidate(
  segments: string[],
  language: string,
): ICandidate | undefined {
  if (!isHostDocumentPath(segments)) {
    return undefined;
  }
  try {
    const canonical = getSeoCanonicalUrl({
      origin: NEXT_PUBLIC_HOST_SERVICE_URL,
      pathname: `/${segments.join("/")}`,
      language,
    });
    if (canonical.length > 2048) {
      return undefined;
    }
    return { canonical, pathname: new URL(canonical).pathname, language };
  } catch {
    return undefined;
  }
}

function candidatesFor(paths: string[][]) {
  const unique = new Map<string, ICandidate>();
  for (const pathsSegments of paths) {
    for (const { code } of internationalization.languages) {
      const candidate = makeCandidate(pathsSegments, code);
      if (candidate) {
        unique.set(candidate.canonical, candidate);
      }
    }
  }
  return [...unique.values()];
}

async function readDocument(candidate: ICandidate, signal: AbortSignal) {
  const fresh = await pageApi.content({
    url: candidate.pathname,
    signal: AbortSignal.any([signal, AbortSignal.timeout(3_000)]),
  });
  if (fresh?.language !== candidate.language) {
    return undefined;
  }
  const { title, passages } = foldBlocks(fresh.blocks);
  if (!title) {
    return undefined;
  }
  return {
    ...candidate,
    checkedAt: Date.now(),
    title,
    passages,
    terms: new Set(words(passages.join(" "))),
    titleTerms: new Set(words(title)),
    pathTerms: new Set(words(decodeURIComponent(candidate.pathname))),
  };
}

function remember(document: IDocument) {
  documents.delete(document.canonical);
  documents.set(document.canonical, document);
  if (documents.size > indexLimit) {
    const oldest = documents.keys().next();
    if (!oldest.done) {
      documents.delete(oldest.value);
      evicted = true;
    }
  }
}

async function readCandidates(candidates: ICandidate[], signal: AbortSignal) {
  const results: IDocument[] = [];
  let successfulReads = 0;
  for (
    let offset = 0;
    offset < candidates.length && !signal.aborted;
    offset += 2
  ) {
    const pair = candidates.slice(offset, offset + 2);
    const reads = await Promise.allSettled(
      pair.map((candidate) => readDocument(candidate, signal)),
    );
    for (const [index, read] of reads.entries()) {
      if (read.status === "fulfilled") {
        pair[index].checkedAt = Date.now();
        successfulReads += 1;
        if (read.value) {
          remember(read.value);
          results.push(read.value);
        } else {
          documents.delete(pair[index].canonical);
        }
      }
    }
  }
  return { results, successfulReads };
}

async function seed() {
  if (seeded || nextSeedAt > Date.now()) {
    return [];
  }
  seedInProgress ??= readCandidates(
    candidatesFor([[]]).slice(0, 2),
    AbortSignal.timeout(3_000),
  )
    .then(({ results, successfulReads }) => {
      seeded = successfulReads > 0;
      return results;
    })
    .finally(() => {
      seedInProgress = undefined;
      nextSeedAt = Date.now() + refreshIntervalMs;
    });
  return seedInProgress;
}

async function refresh() {
  const signal = AbortSignal.timeout(refreshDurationMs);
  if (!catalogue || catalogue.expiresAt <= Date.now()) {
    const pages = await pageApi.urls({
      signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
    });
    if (!pages) {
      return;
    }
    const paths = pages.filter(isSeoIndexablePage).map(({ url }) => url);
    paths.sort(
      (first, second) =>
        first.length - second.length ||
        first.join("/").localeCompare(second.join("/")),
    );
    const candidates = candidatesFor(paths);
    const available = new Set(candidates.map(({ canonical }) => canonical));
    const previous = new Map(
      catalogue?.candidates.map((candidate) => [
        candidate.canonical,
        candidate,
      ]),
    );
    let offset = catalogue?.offset ?? 0;
    if (offset >= candidates.length) {
      offset = 0;
    }
    if (candidates.length <= indexLimit) {
      evicted = false;
    }
    if (
      candidates.some(
        (candidate, index) =>
          catalogue?.candidates[index]?.canonical !== candidate.canonical,
      )
    ) {
      passedCatalogue = false;
    }
    for (const candidate of candidates) {
      candidate.checkedAt = previous.get(candidate.canonical)?.checkedAt;
    }
    for (const key of documents.keys()) {
      if (!available.has(key)) {
        documents.delete(key);
      }
    }
    catalogue = {
      candidates,
      offset,
      expiresAt: Date.now() + catalogueLifetimeMs,
    };
  }

  const { candidates } = catalogue;
  const maximum = Math.min(
    candidates.length,
    catalogue.offset + readsPerRefresh,
  );
  while (catalogue.offset < maximum && !signal.aborted) {
    const end = Math.min(catalogue.offset + readsPerBatch, maximum);
    const expired = Date.now() - documentLifetimeMs;
    const batch = candidates
      .slice(catalogue.offset, end)
      .filter((candidate) => {
        const checkedAt = Math.max(
          candidate.checkedAt ?? 0,
          documents.get(candidate.canonical)?.checkedAt ?? 0,
        );
        return checkedAt <= expired;
      });
    if (batch.length > 0) {
      await readCandidates(batch, signal);
      await delay(250);
    }
    catalogue.offset = end;
  }
  if (catalogue.offset === candidates.length) {
    passedCatalogue = candidates.every(
      ({ checkedAt, canonical }) =>
        checkedAt !== undefined || documents.has(canonical),
    );
    catalogue.offset = 0;
  }
}

function scheduleRefresh() {
  if (refreshInProgress || nextRefreshAt > Date.now()) {
    return;
  }
  refreshInProgress = true;
  after(async () => {
    try {
      await refresh();
    } catch {
      // The next refresh can retry without discarding the usable index.
    } finally {
      refreshInProgress = false;
      nextRefreshAt = Date.now() + refreshIntervalMs;
    }
  });
}

function matchingTerms(terms: Set<string>, query: string[]) {
  return query.filter((term) => terms.has(term)).length;
}

function score(document: IDocument, query: string[]) {
  return (
    matchingTerms(document.titleTerms, query) * 4 +
    matchingTerms(document.pathTerms, query) * 2 +
    matchingTerms(document.terms, query)
  );
}

function snippet(document: IDocument, query: string[]) {
  let passage =
    document.passages.find((text) => text !== document.title) ??
    document.passages[0];
  let maximum = 0;
  for (const text of document.passages) {
    if (text === document.title && document.passages.length > 1) {
      continue;
    }
    const matches = matchingTerms(new Set(words(text)), query);
    if (matches > maximum) {
      maximum = matches;
      passage = text;
    }
  }
  if (passage.length <= snippetLength) {
    return passage;
  }
  return `${passage.slice(0, snippetLength - 1).replace(/\s+\S*$/, "")}…`;
}

export async function searchIndex(
  query: string[],
  signal: AbortSignal,
): Promise<ISearchResults | undefined> {
  if (searchesInProgress >= maxConcurrentSearches) {
    return undefined;
  }

  searchesInProgress += 1;
  try {
    const initial = await seed();
    scheduleRefresh();
    if (!documents.size && !seeded && !passedCatalogue) {
      return undefined;
    }
    const candidates = [...documents.values()]
      .map((document) => ({
        document,
        score: score(document, query),
      }))
      .filter((candidate) => candidate.score > 0)
      .sort(
        (a, b) =>
          b.score - a.score ||
          a.document.canonical.localeCompare(b.document.canonical),
      )
      .slice(0, maxHits)
      .map(({ document }) => document);
    const verified = candidates.filter((candidate) =>
      initial.includes(candidate),
    );
    const unchecked = candidates.filter(
      (candidate) => !verified.includes(candidate),
    );
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(5_000)]);
    const { results, successfulReads } = await readCandidates(
      unchecked,
      deadline,
    );
    if (!verified.length && !successfulReads && unchecked.length) {
      return undefined;
    }
    const hits = [...verified, ...results]
      .map((document) => ({
        url: document.canonical,
        title: document.title,
        snippet: snippet(document, query),
        score: score(document, query),
      }))
      .filter((hit) => hit.score > 0)
      .sort((a, b) => b.score - a.score);
    return {
      hits,
      partial:
        !passedCatalogue || evicted || successfulReads < unchecked.length,
    };
  } finally {
    searchesInProgress -= 1;
  }
}
