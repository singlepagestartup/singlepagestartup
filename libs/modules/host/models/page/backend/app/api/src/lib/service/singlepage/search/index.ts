import { logger } from "@sps/backend-utils";
import { internationalization } from "@sps/shared-configuration";
import {
  pageSearchTerms,
  type IPageSearchResult,
} from "@sps/host/models/page/sdk/model";
import { api as pageApi } from "@sps/host/models/page/sdk/server";
import { isSeoIndexablePage } from "@sps/shared-utils";
import type { SearchRepository } from "../../../repository/search";
import type { Service as RoutingService } from "../routing";
import { pathSteps } from "./paths";
import {
  foldBlocks,
  localizedCandidates,
  scoreDocument,
  snippetFor,
} from "./utils";

type SearchCursor = NonNullable<
  Awaited<ReturnType<SearchRepository["claim"]>>
>["cursor"];

interface ICandidate {
  pathname: string;
  language: string;
}

interface ISearchPage {
  id: string;
  url: string;
  variant: string;
}

interface IPageSearch {
  repository: Pick<
    SearchRepository,
    "candidates" | "claim" | "applyBatch" | "retry"
  >;
  page: (cursor: SearchCursor) => Promise<ISearchPage | undefined>;
  routing: Pick<RoutingService, "searchRecord" | "searchRecords">;
}

interface IPageSearchBatch {
  candidates: ICandidate[];
  cursor: SearchCursor;
  failed: boolean;
}

const maxHits = 5;
const readsPerBatch = 16;
const concurrentReads = 4;
const maxConcurrentQueries = 4;
let activeQueries = 0;

async function readDocument(candidate: ICandidate, signal: AbortSignal) {
  const content = await pageApi.content({
    url: candidate.pathname,
    signal: AbortSignal.any([signal, AbortSignal.timeout(3_000)]),
  });
  if (!content || content.language !== candidate.language) {
    return undefined;
  }
  const { title, titleText, passages } = foldBlocks(content.blocks);
  if (!title || !titleText) {
    return undefined;
  }
  return {
    ...candidate,
    title,
    passages,
    titleTerms: pageSearchTerms(titleText),
    pathTerms: pageSearchTerms(decodeURIComponent(candidate.pathname)),
    bodyTerms: pageSearchTerms(passages.join(" ")),
  };
}

async function readDocuments(candidates: ICandidate[], signal: AbortSignal) {
  const documents: NonNullable<Awaited<ReturnType<typeof readDocument>>>[] = [];
  const revoked: string[] = [];
  let failures = 0;
  for (let offset = 0; offset < candidates.length; offset += concurrentReads) {
    const batch = candidates.slice(offset, offset + concurrentReads);
    if (signal.aborted) {
      failures += candidates.length - offset;
      break;
    }
    const reads = await Promise.allSettled(
      batch.map((candidate) => readDocument(candidate, signal)),
    );
    for (const [index, read] of reads.entries()) {
      if (read.status === "rejected") {
        failures += 1;
      } else if (read.value) {
        documents.push(read.value);
      } else {
        revoked.push(batch[index].pathname);
      }
    }
  }
  return { documents, failures, revoked };
}

export class Service {
  constructor(private readonly dependencies: IPageSearch) {}

  async query(q: string, signal: AbortSignal): Promise<IPageSearchResult> {
    if (activeQueries >= maxConcurrentQueries) {
      throw new Error("Public search capacity temporarily unavailable");
    }
    activeQueries += 1;
    try {
      return await this.findHits(q, signal);
    } finally {
      activeQueries -= 1;
    }
  }

  private async findHits(
    q: string,
    signal: AbortSignal,
  ): Promise<IPageSearchResult> {
    const terms = pageSearchTerms(q).slice(0, 16);
    if (!terms.length) {
      throw new Error(
        "Validation error. Enter a search query with words or numbers.",
      );
    }

    const { candidates, partial } =
      await this.dependencies.repository.candidates(terms);
    // A brand-new installation can answer from its localized home pages while the worker starts.
    const toVerify =
      partial && !candidates.length ? localizedCandidates([]) : candidates;
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(5_000)]);
    const { documents, failures } = await readDocuments(toVerify, deadline);
    if (failures > 0 && failures === toVerify.length) {
      throw new Error("Public search content temporarily unavailable");
    }
    const hits = documents
      .map((document) => ({ document, score: scoreDocument(document, terms) }))
      .filter(({ score }) => score > 0)
      .sort(
        (a, b) =>
          b.score - a.score ||
          a.document.pathname.localeCompare(b.document.pathname),
      )
      .slice(0, maxHits)
      .map(({ document }) => ({
        pathname: document.pathname,
        title: document.title,
        snippet: snippetFor(document, terms),
      }));
    return { hits, partial: partial || failures > 0 };
  }

  async refresh() {
    const { repository } = this.dependencies;
    const scan = await repository.claim();
    if (!scan) {
      return;
    }

    try {
      const page = await this.dependencies.page(scan.cursor);
      if (!page) {
        await repository.applyBatch({
          scan,
          cursor: null,
          documents: [],
          revoked: [],
          failed: false,
          complete: true,
        });
        return;
      }

      const signal = AbortSignal.timeout(40_000);
      const { candidates, cursor, failed } = await this.batch(
        page,
        scan.cursor,
        signal,
      );
      const { documents, failures, revoked } = await readDocuments(
        candidates,
        signal,
      );
      await repository.applyBatch({
        scan,
        cursor,
        documents: documents.map(
          ({ pathname, language, titleTerms, pathTerms, bodyTerms }) => ({
            pathname,
            language,
            titleTerms,
            pathTerms,
            bodyTerms,
          }),
        ),
        revoked,
        failed: failed || failures > 0,
        complete: false,
      });
    } catch (error) {
      await repository.retry(scan);
      throw error;
    }
  }

  protected async batch(
    page: ISearchPage,
    cursor: SearchCursor,
    signal: AbortSignal,
  ): Promise<IPageSearchBatch> {
    const candidates = new Map<string, ICandidate>();
    let next: SearchCursor = { pageId: page.id };
    let failed = false;
    if (isSeoIndexablePage(page)) {
      const pathsPerBatch = Math.max(
        1,
        Math.floor(readsPerBatch / internationalization.languages.length),
      );
      const steps = pathSteps({
        mask: page.url,
        after: cursor?.pageId === page.id ? (cursor.bindings ?? []) : [],
        routing: this.dependencies.routing,
        signal,
      });
      let processed = 0;
      try {
        for await (const step of steps) {
          if (step.segments) {
            for (const candidate of localizedCandidates(step.segments)) {
              candidates.set(candidate.pathname, candidate);
            }
          }
          processed += 1;
          if (processed >= pathsPerBatch) {
            next = { pageId: page.id, bindings: step.bindings };
            break;
          }
        }
      } catch {
        // Continue through the remaining Pages and revisit this source on the next scan.
        failed = true;
      }
    }
    return { candidates: [...candidates.values()], cursor: next, failed };
  }

  start() {
    let failureReported = false;
    const tick = async () => {
      try {
        await this.refresh();
        failureReported = false;
      } catch (error) {
        if (!failureReported) {
          logger.warn("Host Page search indexing failed", error);
          failureReported = true;
        }
      } finally {
        setTimeout(() => void tick(), 1_000).unref();
      }
    };
    setTimeout(() => void tick(), 0).unref();
  }
}
