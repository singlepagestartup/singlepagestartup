/**
 * BDD Suite: public Markdown.
 * Given a guest and a page with saved cards and placements,
 * When the guest opens the page or a named card route,
 * Then only public, active records and placements reach the document.
 */
import {
  defineMarkdownModel,
  defineMarkdownRelation,
  renderMarkdownDefault,
  type IContentRecord,
  type IContentRenderer,
  type IContentSdk,
  type IContentRelationVariant,
  type IMarkdownModelOverride,
} from "@sps/shared-frontend-api";
import {
  ContentDocument,
  createContentPolicy,
  defaultContentLimits,
} from "@sps/shared-frontend-api/markdown";

const pageId = "10000000-0000-4000-8000-000000000001";
const firstId = "10000000-0000-4000-8000-000000000002";
const secondId = "10000000-0000-4000-8000-000000000003";
const hiddenId = "10000000-0000-4000-8000-000000000004";
const heading = { title: 2 } as const;
const pageSource = "site/models/page";
const entrySource = "site/models/entry";
const placement = {
  parent: pageSource,
  parentKey: "pageId",
  childKey: "entryId",
  source: entrySource,
  view: "card",
} satisfies IContentRelationVariant;

function fixture(
  render?: IContentRenderer,
  entryOverride?: IMarkdownModelOverride,
  entryView = placement.view,
  placementReader?: IContentSdk["find"],
  optionalGuestAccess?: true,
) {
  const rows: IContentRecord[] = [
    { id: firstId, variant: "default", title: "First", adminTitle: "Private" },
    { id: secondId, variant: "default", title: "Second" },
    { id: hiddenId, variant: "hidden", title: "Hidden" },
  ];
  const find = jest.fn(async (_props) => rows);
  const findById = jest.fn(async ({ id }) => rows.find((row) => row.id === id));
  const placements: IContentRecord[] = rows.map((row, orderIndex) => ({
    id: row.id,
    variant: "default",
    pageId,
    entryId: row.id,
    orderIndex,
    label: "Placement",
    credential: "Secret",
  }));
  const findPlacements = jest.fn(async (_props) => placements);
  const renderPlacement: IContentRenderer = ({ children, project, data }) => {
    expect(data.credential).toBeUndefined();
    return [
      ...project({ paragraphs: ["label", "credential"] }),
      { type: "list", ordered: false, items: [[...children[0].blocks]] },
    ];
  };
  const policy = createContentPolicy({
    site: {
      models: {
        page: defineMarkdownModel(
          { variants: { default: { fields: { title: 1 } } } },
          { renderers: render && { default: render } },
        ),
        entry: defineMarkdownModel(
          {
            api: { find, findById },
            routeSource: "site.entries",
            variants: {
              default: {
                fields: { paragraphs: ["adminTitle"] },
                render: () => [{ type: "paragraph", text: "Detail only" }],
                card: {
                  ...heading,
                  render: ({ blocks, data }) => {
                    expect(data.adminTitle).toBeUndefined();
                    return blocks;
                  },
                },
                views: { "guide-card": { ...heading } },
              },
              hidden: { fields: heading },
            },
          },
          entryOverride,
        ),
      },
      relations: {
        "pages-to-entries": defineMarkdownRelation(
          {
            api: { find: placementReader ?? findPlacements },
            variants: {
              default: { ...placement, view: entryView, optionalGuestAccess },
            },
          },
          { renderers: { default: renderPlacement } },
        ),
      },
    },
  });
  const document = new ContentDocument(
    policy,
    defaultContentLimits,
    "/en/page",
    "en",
  );
  const page = { id: pageId, variant: "default", title: "Page" };
  return { document, page, find, findById, findPlacements, rows, placements };
}

it("composes published cards in Startup order through a relation renderer", async () => {
  const { document, page, find, findPlacements } = fixture(
    ({ blocks, children }) => [
      ...blocks,
      ...children
        .filter(
          (child) =>
            child.source === entrySource &&
            child.relation === "site/relations/pages-to-entries" &&
            child.relationVariant === "default",
        )
        .reverse()
        .flatMap((child) => child.blocks),
    ],
  );
  await expect(document.blocks(pageSource, page)).resolves.toEqual({
    blocks: [
      { type: "heading", level: 1, text: "Page" },
      { type: "paragraph", text: "Placement" },
      {
        type: "list",
        ordered: false,
        items: [[{ type: "heading", level: 2, text: "Second" }]],
      },
      { type: "paragraph", text: "Placement" },
      {
        type: "list",
        ordered: false,
        items: [[{ type: "heading", level: 2, text: "First" }]],
      },
    ],
  });
  for (const read of [find, findPlacements]) {
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({ credentials: "omit" }),
      }),
    );
    expect(read.mock.calls[0][0].options.headers.Authorization).toBeUndefined();
  }
});

it("uses the effective Startup renderer for each independently declared card view", async () => {
  const defaultRenderer = jest.fn(() => []);
  const card: IContentRenderer = ({ project }) => project({ title: 3 });
  const guideCard: IContentRenderer = ({ project }) => project({ title: 4 });
  const startup = {
    renderers: { default: defaultRenderer, card, "guide-card": guideCard },
  };
  for (const [view, level] of [
    ["card", 3],
    ["guide-card", 4],
  ] as const) {
    const { document, page } = fixture(undefined, startup, view);
    await expect(document.blocks(pageSource, page)).resolves.toMatchObject({
      blocks: expect.arrayContaining([
        {
          type: "list",
          ordered: false,
          items: [[{ type: "heading", level, text: "First" }]],
        },
      ]),
    });
  }
  expect(defaultRenderer).not.toHaveBeenCalled();
});

it("does not grant a disabled or undeclared view through a renderer registration", async () => {
  const render = jest.fn(() => [
    { type: "paragraph" as const, text: "Unexpected" },
  ]);
  const disabled = fixture(undefined, {
    variants: { card: false },
    renderers: { card: render },
  });
  const missing = fixture(
    undefined,
    { renderers: { special: render } },
    "special",
  );
  for (const { document, page } of [disabled, missing]) {
    await expect(document.blocks(pageSource, page)).resolves.toEqual({
      blocks: [{ type: "heading", level: 1, text: "Page" }],
    });
  }
  expect(render).not.toHaveBeenCalled();
});

it("requires the named route's blocks to survive final body composition", async () => {
  const kept = fixture(renderMarkdownDefault);
  const omitted = fixture(({ blocks }) => blocks);
  for (const { document } of [kept, omitted]) {
    await expect(
      document.resolveParams({ "site.entries.id": firstId }),
    ).resolves.toBe(true);
  }
  await expect(
    kept.document.blocks(pageSource, kept.page),
  ).resolves.toBeDefined();
  await expect(
    omitted.document.blocks(pageSource, omitted.page),
  ).resolves.toBeUndefined();
  expect(kept.findById).toHaveBeenCalledWith(
    expect.objectContaining({
      id: firstId,
      options: expect.objectContaining({ credentials: "omit" }),
    }),
  );
});

it("omits a deleted card and a deleted placement returned by guest readers", async () => {
  const { document, page, rows, placements } = fixture();
  rows[0].deletedAt = new Date("2026-04-04T00:00:00.123Z");
  placements[1].deletedAt = "2026-04-05T00:00:00.456Z";

  await expect(
    document.resolveParams({ "site.entries.id": firstId }),
  ).resolves.toBe(false);
  await expect(document.blocks(pageSource, page)).resolves.toEqual({
    blocks: [{ type: "heading", level: 1, text: "Page" }],
  });
  expect(document.publicRecordIds(entrySource)).toEqual([]);
});

it("omits a denied relation without running its card renderer", async () => {
  const { document, page, find, findPlacements } = fixture();
  findPlacements.mockRejectedValueOnce({ status: 403 });
  await expect(document.blocks(pageSource, page)).resolves.toEqual({
    partial: true,
    blocks: [{ type: "heading", level: 1, text: "Page" }],
  });
  expect(find).not.toHaveBeenCalled();
});

it("omits an explicitly optional guest-denied collection without flagging an incomplete document", async () => {
  const { document, page, find, findPlacements } = fixture(
    undefined,
    undefined,
    undefined,
    undefined,
    true,
  );
  findPlacements.mockRejectedValueOnce({ status: 403 });
  await expect(document.blocks(pageSource, page)).resolves.toEqual({
    blocks: [{ type: "heading", level: 1, text: "Page" }],
  });
  expect(find).not.toHaveBeenCalled();
});

it("bounds read-only operations independently of collection and exact reads", async () => {
  const operation = jest.fn(async () => ({ amount: "10" }));
  const policy = createContentPolicy({
    site: {
      models: {
        page: defineMarkdownModel({
          variants: {
            default: {
              fields: { title: 1 },
              project: async (context) => {
                await context.read("site", operation, {});
                await context.read("site", operation, {});
                return {};
              },
            },
          },
        }),
      },
      relations: {},
    },
  });
  const doc = new ContentDocument(
    policy,
    { ...defaultContentLimits, operationReads: 1 },
    "/en",
    "en",
  );
  await expect(
    doc.blocks(pageSource, { id: pageId, variant: "default", title: "Page" }),
  ).rejects.toThrow("operation read limit");
  expect(operation).toHaveBeenCalledTimes(1);
});

it("delegates to an effective same-source renderer without cycling", async () => {
  const model = defineMarkdownModel(
    {
      variants: {
        default: {
          render: ({ renderVariant }) => renderVariant?.("preview") ?? [],
        },
        preview: { fields: heading },
      },
    },
    {
      renderers: {
        preview: ({ project, renderVariant }) => [
          ...(renderVariant?.("default") ?? []),
          ...(renderVariant?.("hidden") ?? []),
          ...project({ paragraphs: ["caption"] }),
        ],
      },
    },
  );
  const policy = createContentPolicy({
    site: { models: { page: model }, relations: {} },
  });
  const doc = new ContentDocument(policy, defaultContentLimits, "/", "en");
  await expect(
    doc.blocks(pageSource, {
      id: pageId,
      variant: "default",
      title: "Shared heading",
      caption: { en: "Startup preview" },
    }),
  ).resolves.toEqual({
    blocks: [{ type: "paragraph", text: "Startup preview" }],
  });
});

it("counts renderer output against the text budget and drops non-public image URLs", async () => {
  const policy = createContentPolicy({
    site: {
      models: {
        page: {
          variants: {
            default: {
              render: () => [
                { type: "image", src: "/public/hero.webp", alt: "" },
                {
                  type: "image",
                  src: "https://cdn.test/hero.webp?sig=private",
                  alt: "Private",
                },
              ],
            },
          },
        },
      },
      relations: {},
    },
  });
  const doc = new ContentDocument(policy, defaultContentLimits, "/", "en");
  const page = { id: pageId, variant: "default" };
  await expect(doc.blocks(pageSource, page)).resolves.toEqual({
    blocks: [{ type: "image", src: "/public/hero.webp", alt: "" }],
  });
  const limited = new ContentDocument(
    policy,
    { ...defaultContentLimits, characters: 4 },
    "/",
    "en",
  );
  await expect(limited.blocks(pageSource, page)).rejects.toThrow("text limit");
});

it("continues after a full metadata page of denied placements", async () => {
  const { document, page } = fixture(
    undefined,
    undefined,
    undefined,
    async (props) => {
      if (props?.params?.offset === 0) {
        props.onCollectionRead?.(
          Array.from({ length: props.params.limit }, (_, i) => String(i)),
        );
        return [];
      }
      props?.onCollectionRead?.([firstId]);
      return [
        {
          id: firstId,
          variant: "default",
          pageId,
          entryId: firstId,
          orderIndex: 100,
        },
      ];
    },
  );

  await expect(document.blocks(pageSource, page)).resolves.toEqual({
    blocks: [
      { type: "heading", level: 1, text: "Page" },
      {
        type: "list",
        ordered: false,
        items: [[{ type: "heading", level: 2, text: "First" }]],
      },
    ],
  });
});
