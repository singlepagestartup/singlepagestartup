import { api as pageApi } from "@sps/host/models/page/sdk/server";
import { pageSearchTerms } from "@sps/host/models/page/sdk/model";
import { Service as RoutingService } from "../routing";
import { Service } from "./index";
import { pathSteps } from "./paths";
import { foldBlocks } from "./utils";

jest.mock("@sps/host/models/page/sdk/server", () => ({
  api: { content: jest.fn() },
}));
jest.mock("@sps/shared-configuration", () => ({
  internationalization: {
    defaultLanguage: { code: "ru" },
    languages: [{ code: "ru" }, { code: "en" }],
  },
}));

const read = jest.mocked(pageApi.content);
const signal = new AbortController().signal;

function fixture() {
  const repository = {
    candidates: jest.fn(),
    claim: jest.fn(),
    applyBatch: jest.fn(),
    retry: jest.fn(),
  };
  const routing = { searchRecord: jest.fn(), searchRecords: jest.fn() };
  const page = jest.fn();
  const search = new Service({ repository, routing, page });
  return { repository, routing, page, search };
}

beforeEach(() => {
  read.mockReset();
});

it("indexes an image's alt text without including its destination", () => {
  expect(
    foldBlocks([
      { type: "heading", level: 1, text: "Guide" },
      { type: "image", src: "/public/asset-filename.webp", alt: "A diagram" },
      { type: "image", src: "/public/decoration.webp", alt: "" },
    ]),
  ).toEqual({
    title: "Guide",
    titleText: "Guide",
    passages: ["Guide", "A diagram"],
  });
});

it("returns public home matches and partial coverage when storage is empty", async () => {
  const { repository, search } = fixture();
  repository.candidates.mockResolvedValue({ candidates: [], partial: true });
  read.mockImplementation(async ({ url }) =>
    url === "/ru"
      ? {
          language: "ru",
          blocks: [{ type: "heading", text: "Фреймворк", level: 1 }],
        }
      : undefined,
  );

  await expect(search.query("Фреймворк", signal)).resolves.toEqual({
    partial: true,
    hits: [{ pathname: "/ru", title: "Фреймворк", snippet: "Фреймворк" }],
  });
  expect(repository.claim).not.toHaveBeenCalled();
});

it("rechecks ranked hits and excludes revoked, stale, and mismatched locale content", async () => {
  const { repository, search } = fixture();
  repository.candidates.mockResolvedValue({
    candidates: [
      { pathname: "/en/revoked", language: "en" },
      { pathname: "/ru/wrong-locale", language: "ru" },
      { pathname: "/en/new", language: "en" },
      { pathname: "/en/stale", language: "en" },
    ],
    partial: false,
  });
  read
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce({
      language: "en",
      blocks: [{ type: "paragraph", text: "design" }],
    })
    .mockResolvedValueOnce({
      language: "en",
      blocks: [
        { type: "heading", level: 2, text: "Article overview" },
        { type: "heading", level: 1, text: "Design workflow" },
        {
          type: "link",
          text: "Current design material.",
          href: "/en/resource",
        },
      ],
    })
    .mockResolvedValueOnce({
      language: "en",
      blocks: [{ type: "paragraph", text: "Renamed" }],
    });

  await expect(search.query("design", signal)).resolves.toEqual({
    partial: false,
    hits: [
      {
        pathname: "/en/new",
        title: "Design workflow",
        snippet: "Current design material.",
      },
    ],
  });
});

it("indexes and excerpts a match near the end of a long public paragraph", async () => {
  const { repository, search, page } = fixture();
  const pathname = "/en/long-article";
  repository.claim.mockResolvedValue({ cursor: null });
  page.mockResolvedValue({
    id: "page",
    url: "/long-article",
    variant: "default",
  });
  read.mockImplementation(async ({ url }) =>
    url === pathname
      ? {
          language: "en",
          blocks: [
            { type: "heading", level: 1, text: "A long article" },
            {
              type: "paragraph",
              text: `${"Introductory material. ".repeat(250)} The appendix covers dendrochronology.`,
            },
          ],
        }
      : undefined,
  );
  await search.refresh();
  expect(repository.applyBatch).toHaveBeenCalledWith(
    expect.objectContaining({
      failed: false,
      documents: [
        expect.objectContaining({
          bodyTerms: expect.arrayContaining(["dendrochronology"]),
        }),
      ],
    }),
  );

  repository.candidates.mockResolvedValue({
    partial: false,
    candidates: [{ pathname, language: "en" }],
  });
  const result = await search.query("dendrochronology", signal);
  expect(result.hits).toHaveLength(1);
  expect(result.hits[0].snippet).toMatch(
    /^….*The appendix covers dendrochronology\.$/,
  );
  expect(result.hits[0].snippet.length).toBeLessThanOrEqual(240);
});

it("keeps oversized terms out of every indexed field without failing the batch", async () => {
  const { repository, search, page } = fixture();
  const longTerm = "界".repeat(4_000);
  const path = `/article/${"r".repeat(800)}`;
  repository.claim.mockResolvedValue({ cursor: null });
  page.mockResolvedValue({ id: "page", url: path, variant: "default" });
  read.mockImplementation(async ({ url }) =>
    url === `/en${path}`
      ? {
          language: "en",
          blocks: [
            { type: "heading", level: 1, text: `${longTerm} Appendix` },
            { type: "paragraph", text: `${longTerm} readable` },
          ],
        }
      : undefined,
  );
  await search.refresh();
  expect(repository.applyBatch).toHaveBeenCalledWith(
    expect.objectContaining({
      failed: false,
      documents: [
        {
          pathname: `/en${path}`,
          language: "en",
          titleTerms: ["appendix"],
          pathTerms: ["en", "article"],
          bodyTerms: ["appendix", "readable"],
        },
      ],
    }),
  );
  const querySizedTerm = "界".repeat(160);
  expect(
    pageSearchTerms(`${querySizedTerm} ${querySizedTerm}界 ${longTerm}`),
  ).toEqual([querySizedTerm]);
});

it("retains a bounded multi-binding checkpoint and resumes after its exact position", async () => {
  const { routing } = fixture();
  const sources = {
    "shop.parents": [
      { id: "1", slug: "first" },
      { id: "2", slug: "second" },
    ],
    "shop.children": [{ id: "3" }, { id: "4" }],
  };
  routing.searchRecord.mockImplementation(
    async (name: keyof typeof sources, id: string) =>
      sources[name].find((record) => record.id === id),
  );
  routing.searchRecords.mockImplementation(async function* ({
    name,
    after,
  }: {
    name: keyof typeof sources;
    after?: string;
  }) {
    for (const record of sources[name]) {
      if (!after || record.id > after) {
        yield { id: record.id, record };
      }
    }
  });
  const props = {
    mask: "/catalog/[shop.parents.slug]/[shop.children.id]",
    routing,
    signal,
  };
  const first = await pathSteps({ ...props, after: [] }).next();
  expect(first.value).toEqual({
    bindings: ["1", "3"],
    segments: ["catalog", "first", "3"],
  });

  const resumed = [];
  for await (const step of pathSteps({
    ...props,
    after: first.value.bindings,
  })) {
    if (step.segments) {
      resumed.push(step.segments);
    }
  }
  expect(resumed).toEqual([
    ["catalog", "first", "4"],
    ["catalog", "second", "3"],
    ["catalog", "second", "4"],
  ]);
});

it("uses the registered guest projection even when there is no generic collection", async () => {
  const routing = new RoutingService();
  const author = { id: "2", variant: "author", title: "Guest author" };
  const read = jest.fn().mockResolvedValue([author]);
  const exact = jest.fn().mockResolvedValue(author);
  const records = [];
  for await (const row of routing.searchRecords({
    name: "social.profiles",
    after: "1",
    signal,
    exactIds: new Map(),
    read,
  })) {
    records.push(row);
  }
  expect(records).toEqual([{ id: author.id, record: author }]);
  expect(read).toHaveBeenCalledWith({ after: "1", limit: 32, signal });
  await expect(
    routing.searchRecord("social.profiles", author.id, signal, {
      read: exact,
    }),
  ).resolves.toEqual(author);
  expect(exact).toHaveBeenCalledWith({
    id: author.id,
    options: expect.objectContaining({
      cache: "no-store",
      credentials: "omit",
      signal,
    }),
  });
});

it("records partial progress on transient verification errors without dropping existing entries", async () => {
  const { repository, search, page } = fixture();
  const scan = { cursor: null, scanId: "scan" };
  repository.claim.mockResolvedValue(scan);
  page.mockResolvedValue({ id: "page", url: "/article", variant: "default" });
  read.mockRejectedValueOnce(new Error("network"));
  read.mockResolvedValueOnce({
    language: "en",
    blocks: [{ type: "paragraph", text: "Article" }],
  });
  await search.refresh();
  expect(repository.applyBatch).toHaveBeenCalledWith({
    scan,
    cursor: { pageId: "page" },
    documents: [
      {
        pathname: "/en/article",
        language: "en",
        titleTerms: ["article"],
        pathTerms: ["en", "article"],
        bodyTerms: ["article"],
      },
    ],
    revoked: [],
    failed: true,
    complete: false,
  });
});
