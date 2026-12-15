/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { act, render, screen, waitFor } from "@testing-library/react";
import { queryClient as mockQueryClient } from "@sps/shared-frontend-client-api";
import { Component } from "./index";
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  NEXT_PUBLIC_API_SERVICE_URL: "http://api.test",
}));
jest.mock("@paralleldrive/cuid2", () => ({ createId: () => "article-reader" }));
jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  articleAccessTopics: ["rbac.subjects-to-roles"],
  publicationProductLimit: 100,
}));
jest.mock("@sps/blog/models/article/sdk/model", () => ({
  privatePublicationArticleVariant: "publication-with-private-content",
}));
let mockInline = false;
let mockProduct = false;
let mockTiers = false;
let mockAuthorized = false;
let mockLocked = false;
let mockRevoked = false;
let mockDeniedSecondPlacement = false;
let mockSubjectId: string | null;
let mockWidgetError: number | undefined;
let mockFilePlacements: Array<{ id: string; fileStorageModuleFileId: string }>;
const mockFileListing = jest.fn();
const mockMetadata = jest.fn();
const mockFileId = "a0c743fc-39a4-4d85-9b18-d9880e4e6d50";
const placementPath = "/api/blog/articles-to-website-builder-module-widgets";
const widgetPath = "/api/website-builder/widgets";
const apiHost = "http://api.test";
const wb = "/api/website-builder";
const fileLinkPath = `${wb}/widgets-to-file-storage-module-files`;
const rootRelations = [
  `${wb}/widgets-to-sliders`,
  `${wb}/widgets-to-features`,
  `${wb}/widgets-to-buttons-arrays`,
  fileLinkPath,
  `${wb}/widgets-to-logotypes`,
];
const placementId = "1b68c7f7-e787-41c5-90e8-1bbdeaf1f023";
const otherPlacementId = "a431c409-d356-4b1f-b4f3-a29feac6158f";
const widgetId = "26e1db5b-1e9a-456a-93eb-23768a6cee6c";
const inlineId = "5c451826-331f-41c6-a37d-0afb5b208e97";
const mockFetch = jest.fn<Promise<Response>, [string, RequestInit]>();
jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("server-only", () => ({}), { virtual: true });
jest.mock(
  "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model",
  () => ({
    clientHost: "http://api.test",
    route: "/api/blog/articles-to-website-builder-module-widgets",
    privateArticleWidgetPlacementVariant: "private",
  }),
);
jest.mock("@sps/website-builder/models/widget/sdk/model", () => ({
  clientHost: "http://api.test",
  route: "/api/website-builder/widgets",
  protectedTextWidgetVariant: "content-protected-rich",
  publicationMaterialFileIds: (material: any) =>
    new Set(
      material.items.flatMap((item: any) =>
        item.fileStorageModuleFileId ? [item.fileStorageModuleFileId] : [],
      ),
    ),
}));
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  Provider: jest.requireActual("@sps/shared-frontend-client-api").Provider,
  queryClient: jest.requireActual("@sps/shared-frontend-client-api")
    .queryClient,
  api: {
    blogArticlePrivateFilePlacements: (props: unknown) => {
      mockFileListing(props);
      return {
        isPending: false,
        isError: false,
        data: { placements: mockFilePlacements },
      };
    },
    blogArticleWidgetContent: jest.requireActual(
      "@sps/rbac/models/subject/sdk/client/src/lib/singlepage/blog-module/article/widget-content",
    ).blogArticleWidgetContent,
    privateMediaMetadata: (...args: unknown[]) => mockMetadata(...args),
  },
  privateMediaPath: (target: string[]) =>
    `/api/private-media/${target.join("/")}`,
}));
jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: ({ children, fallback, variant }: any) => {
    if (variant === "authentication-me-default") {
      return mockSubjectId
        ? children({ data: { id: mockSubjectId }, authenticated: true })
        : fallback;
    }
    return mockAuthorized ? children : fallback;
  },
}));
jest.mock("@sps/blog/models/article/frontend/component", () => ({
  Component: ({ actionHref, accessActions, access, onRetry }: any) =>
    access === "error" ? (
      <button onClick={onRetry}>Retry</button>
    ) : accessActions ? (
      accessActions.map((action: any) => (
        <a href={action.href} key={action.id}>
          {action.title}
        </a>
      ))
    ) : (
      <a href={actionHref}>Subscription required</a>
    ),
}));
jest.mock(
  "@sps/blog/relations/articles-to-ecommerce-module-products/sdk/model",
  () => ({ publicationAccessProductVariant: "access" }),
);
jest.mock(
  "@sps/blog/relations/articles-to-ecommerce-module-products/frontend/component",
  () => ({
    Component: ({ children, apiProps }: any) => {
      expect(apiProps.params.filters.and).toEqual([
        { column: "articleId", method: "eq", value: "article" },
        { column: "variant", method: "eq", value: "access" },
      ]);
      return children({
        data: mockTiers
          ? ["paid", "advanced", "advanced"].map(
              (ecommerceModuleProductId) => ({ ecommerceModuleProductId }),
            )
          : mockProduct
            ? [{ ecommerceModuleProductId: "paid" }]
            : [],
      });
    },
  }),
);
jest.mock("@sps/ecommerce/models/product/frontend/component", () => ({
  Component: ({ children, apiProps }: any) => {
    expect(apiProps.params.filters.and).toEqual([
      {
        column: "id",
        method: "inArray",
        value: mockTiers ? ["paid", "advanced"] : ["paid"],
      },
    ]);
    return children({
      data: [
        {
          id: "paid",
          slug: "members",
          type: "subscription",
          title: { ru: "Базовая" },
        },
        ...(mockTiers
          ? [
              {
                id: "advanced",
                slug: "pro",
                type: "subscription",
                title: { ru: "Расширенная" },
              },
              { id: "other", slug: "unrelated" },
            ]
          : []),
      ],
    });
  },
}));
jest.mock(
  "@sps/blog/relations/articles-to-website-builder-module-widgets/frontend/component",
  () => ({
    Component: (props: any) => {
      if (props.variant !== "private" || props.dataSource !== "props")
        throw new Error("No public lookup for protected placements");
      return <div data-testid="article-widget">{props.children}</div>;
    },
  }),
);
jest.mock("@sps/website-builder/models/widget/frontend/component", () => ({
  Component: ({ data, variant, dataSource, material, media }: any) => {
    if (variant !== "content-protected-rich" || dataSource !== "props")
      throw new Error("No public lookup for protected widgets");
    return (
      <>
        <p>{data.description.en}</p>
        {material?.items.map((item: any, i: number) => (
          <section key={i}>
            {item.title?.en}
            {item.buttons?.map((button: any) => (
              <span key={button.url}>{button.title?.en}</span>
            ))}
            {media[item.fileStorageModuleFileId]}
          </section>
        ))}
      </>
    );
  },
}));
jest.mock("./PrivateArticleFile", () => ({
  PrivateArticleFile: ({ metadata, streamSrc }: any) => (
    <div data-source={streamSrc}>{metadata.name}</div>
  ),
}));
const props = {
  isServer: false,
  variant: "me-blog-module-article-private-content-default",
  language: "ru",
  blogModuleArticle: { id: "article" },
} as const;
function signIn(subjectId = "reader") {
  mockSubjectId = subjectId;
  const claims = { subject: { id: subjectId }, exp: 4_102_444_800 };
  const jwt = `header.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.test`;
  document.cookie = `rbac.subject.jwt=${jwt}; path=/`;
  return jwt;
}

function signOut() {
  mockSubjectId = null;
  document.cookie = "rbac.subject.jwt=; Max-Age=0; path=/";
}

function jsonResponse(data: unknown, status = 200) {
  return new Response(
    JSON.stringify(
      status === 200
        ? { data, ...(Array.isArray(data) && { metadataOnly: true }) }
        : { message: "Denied" },
    ),
    {
      status,
      headers: { "content-type": "application/json" },
    },
  );
}

const originalFetch = global.fetch;
beforeEach(() => {
  mockInline = false;
  mockProduct = false;
  mockTiers = false;
  mockAuthorized = false;
  mockRevoked = false;
  mockLocked = false;
  mockDeniedSecondPlacement = false;
  mockWidgetError = undefined;
  signOut();
  mockFilePlacements = [
    { id: "file-link", fileStorageModuleFileId: mockFileId },
  ];
  mockFileListing.mockClear();
  mockMetadata.mockReset();
  mockQueryClient.clear();
  mockFetch.mockReset();
  mockFetch.mockImplementation(async (request) => {
    switch (new URL(request).pathname) {
      case placementPath:
        return jsonResponse([
          ...(mockAuthorized || mockLocked
            ? [{ id: placementId, orderIndex: 0 }]
            : []),
          ...(mockDeniedSecondPlacement
            ? [{ id: otherPlacementId, orderIndex: 1 }]
            : []),
        ]);
      case `${placementPath}/${placementId}`:
        return mockLocked
          ? jsonResponse(null, 403)
          : jsonResponse({
              id: placementId,
              articleId: "article",
              variant: "private",
              websiteBuilderModuleWidgetId: widgetId,
            });
      case `${placementPath}/${otherPlacementId}`:
        return jsonResponse(null, 404);
      case `${widgetPath}/${widgetId}`:
        return mockRevoked || mockWidgetError
          ? jsonResponse(null, mockWidgetError ?? 403)
          : jsonResponse({
              id: widgetId,
              variant: "content-protected-rich",
              description: { en: "Only paid readers" },
              material: {
                kind: "slider",
                items: [{ title: { en: "Unverified aggregate" } }],
              },
            });
      case fileLinkPath:
        return jsonResponse(
          mockInline ? [{ id: inlineId, orderIndex: 0 }] : [],
        );
      case `${fileLinkPath}/${inlineId}`:
        return jsonResponse({
          id: inlineId,
          widgetId,
          fileStorageModuleFileId: mockFileId,
          orderIndex: 0,
        });
      default:
        if (rootRelations.includes(new URL(request).pathname))
          return jsonResponse([]);
        throw new Error(`Unexpected request ${request}`);
    }
  });
  global.fetch = mockFetch as unknown as typeof fetch;
});
afterEach(() => {
  global.fetch = originalFetch;
  signOut();
});
it("links a guest to the exact access product without loading the protected body", async () => {
  mockProduct = true;
  render(
    <Component
      {...props}
      blogModuleArticle={
        {
          ...props.blogModuleArticle,
          variant: "publication-with-private-content",
        } as any
      }
    />,
  );
  expect(await screen.findByRole("link")).toHaveAttribute(
    "href",
    "/ru/ecommerce/products/members",
  );
  expect(mockFetch).not.toHaveBeenCalled();
  expect(mockMetadata).not.toHaveBeenCalled();
});
it("retains the catalogue link for an existing role-managed article", async () => {
  signIn();
  mockMetadata.mockRejectedValue(new Error("not found", { cause: 404 }));
  render(
    <Component
      {...props}
      blogModuleArticle={
        {
          ...props.blogModuleArticle,
          variant: "overview-with-private-content-default",
        } as any
      }
    />,
  );
  expect(await screen.findByRole("link")).toHaveAttribute(
    "href",
    "/ru/ecommerce",
  );
});
it("does not request private text or file metadata for a guest", async () => {
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  expect(await screen.findByText("Subscription required")).toBeVisible();
  expect(mockFetch).not.toHaveBeenCalled();
  expect(mockFileListing).not.toHaveBeenCalled();
  expect(mockMetadata).not.toHaveBeenCalled();
  expect(screen.queryByTestId("article-widget")).not.toBeInTheDocument();
});

it.each([false, true])(
  "shows an authorized file and preserves separately authorized widgets (%s)",
  async (widgetsAllowed) => {
    signIn();
    mockAuthorized = widgetsAllowed;
    mockMetadata.mockResolvedValue({
      name: "lesson.mp4",
      mimeType: "video/mp4",
    });
    render(
      <Component
        {...props}
        blogModuleArticle={props.blogModuleArticle as any}
      />,
    );

    expect(await screen.findByText("lesson.mp4")).toHaveAttribute(
      "data-source",
      `/api/private-media/files/${mockFileId}`,
    );
    expect(screen.queryByText("Subscription required")).not.toBeInTheDocument();
    if (widgetsAllowed)
      expect(await screen.findByTestId("article-widget")).toBeVisible();
    else expect(screen.queryByTestId("article-widget")).not.toBeInTheDocument();
    expect(mockMetadata).toHaveBeenCalledWith(
      expect.objectContaining({ target: ["files", mockFileId] }),
    );
    expect(mockFileListing).toHaveBeenCalledWith({ articleId: "article" });
  },
);

it("keeps the offer and requests no file metadata when Subject returns no placements", async () => {
  signIn();
  mockFilePlacements = [];
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );

  expect(await screen.findByText("Subscription required")).toBeVisible();
  expect(mockFileListing).toHaveBeenCalledWith({ articleId: "article" });
  expect(mockMetadata).not.toHaveBeenCalled();
});

it("drops a file after a role change invalidates its access metadata", async () => {
  signIn();
  mockMetadata
    .mockResolvedValueOnce({ name: "exclusive.mp4", mimeType: "video/mp4" })
    .mockRejectedValue(new Error("not found", { cause: 404 }));
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  expect(await screen.findByText("exclusive.mp4")).toBeVisible();
  await act(async () => {
    await mockQueryClient.invalidateQueries({
      predicate: (query: { meta?: Record<string, unknown> }) =>
        Array.isArray(query.meta?.topics) &&
        query.meta.topics.includes("rbac.subjects-to-roles"),
    });
  });
  await waitFor(() =>
    expect(screen.queryByText("exclusive.mp4")).not.toBeInTheDocument(),
  );
  expect(await screen.findByText("Subscription required")).toBeVisible();
});

it("omits file names on denied metadata and retains the locked fallback", async () => {
  signIn();
  mockMetadata.mockRejectedValue(
    new Error("denied secret-file.mp4", { cause: 403 }),
  );
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );

  await waitFor(() =>
    expect(screen.getByText("Subscription required")).toBeVisible(),
  );
  expect(screen.queryByText(/secret-file/)).not.toBeInTheDocument();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
it("reads placement metadata, the placement and the widget with the current JWT", async () => {
  const jwt = signIn();
  mockAuthorized = true;
  mockMetadata.mockRejectedValue(new Error("not found", { cause: 404 }));
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  expect(await screen.findByTestId("article-widget")).toHaveTextContent(
    "Only paid readers",
  );
  const urls = mockFetch.mock.calls.map(([url]) => new URL(url));
  expect(urls.map(({ pathname }) => pathname)).toEqual([
    placementPath,
    `${placementPath}/${placementId}`,
    `${widgetPath}/${widgetId}`,
    ...rootRelations,
  ]);
  expect(Object.fromEntries(urls[0].searchParams)).toEqual({
    "filters[and][0][column]": "articleId",
    "filters[and][0][method]": "eq",
    "filters[and][0][value]": "article",
    "orderBy[and][0][column]": "orderIndex",
    "orderBy[and][0][method]": "asc",
    "orderBy[and][1][column]": "id",
    "orderBy[and][1][method]": "asc",
  });
  for (const [url, options] of mockFetch.mock.calls) {
    expect(new URL(url).origin).toBe(apiHost);
    expect(new Headers(options.headers).get("Authorization")).toBe(
      `Bearer ${jwt}`,
    );
    expect(options.cache).toBe("no-store");
  }
  const scopedQueries = mockQueryClient
    .getQueryCache()
    .getAll()
    .filter((query) => query.meta?.protectedContentScope);
  expect(scopedQueries.map((query) => query.queryKey[0])).toEqual(
    expect.arrayContaining([
      placementPath,
      `${placementPath}/${placementId}`,
      `${widgetPath}/${widgetId}`,
      ...rootRelations,
    ]),
  );
  expect(screen.queryByText("Unverified aggregate")).not.toBeInTheDocument();
  expect(
    scopedQueries.every(
      ({ queryKey }) => !JSON.stringify(queryKey).includes(jwt),
    ),
  ).toBe(true);
});

it("drops the cached body after a direct widget denial", async () => {
  signIn();
  mockAuthorized = true;
  mockMetadata.mockRejectedValue(new Error("not found", { cause: 404 }));
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  expect(await screen.findByText("Only paid readers")).toBeVisible();
  mockRevoked = true;
  await act(async () => {
    await mockQueryClient.invalidateQueries({
      queryKey: [`${widgetPath}/${widgetId}`],
    });
  });
  expect(await screen.findByText("Subscription required")).toBeVisible();
  expect(screen.queryByText("Only paid readers")).not.toBeInTheDocument();
  expect(
    mockQueryClient
      .getQueriesData({ queryKey: [`${widgetPath}/${widgetId}`] })
      .map(([, data]) => data),
  ).toEqual([null]);
});

it("keeps a locked continuation when only the file grant is present", async () => {
  signIn();
  mockLocked = true;
  mockMetadata.mockResolvedValue({
    name: "public-to-my-role.mp4",
    mimeType: "video/mp4",
  });
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  expect(await screen.findByText("public-to-my-role.mp4")).toBeVisible();
  expect(await screen.findByText("Subscription required")).toBeVisible();
  expect(screen.queryByTestId("article-widget")).toBeNull();
  expect(
    mockFetch.mock.calls.some(([url]) =>
      new URL(url).pathname.startsWith(widgetPath),
    ),
  ).toBe(false);
});

it("renders an authorized placement beside one locked offer for a denied placement", async () => {
  signIn();
  mockAuthorized = true;
  mockDeniedSecondPlacement = true;
  mockFilePlacements = [];
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  expect(await screen.findByText("Only paid readers")).toBeVisible();
  expect(await screen.findByText("Subscription required")).toBeVisible();
  expect(screen.getAllByRole("link")).toHaveLength(1);
  expect(mockFetch.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
    placementPath,
    `${placementPath}/${placementId}`,
    `${placementPath}/${otherPlacementId}`,
    `${widgetPath}/${widgetId}`,
    ...rootRelations,
  ]);
});

it("offers a retry for an unavailable widget and shows it when the request recovers", async () => {
  signIn();
  mockAuthorized = true;
  mockFilePlacements = [];
  mockWidgetError = 503;
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  const retry = await screen.findByRole("button", { name: "Retry" });
  mockWidgetError = undefined;
  await act(async () => retry.click());
  expect(await screen.findByText("Only paid readers")).toBeVisible();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("cleans protected query data after logout and account switching", async () => {
  signIn();
  mockAuthorized = true;
  mockFilePlacements = [];
  const mounted = () => (
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />
  );
  const view = render(mounted());
  expect(await screen.findByText("Only paid readers")).toBeVisible();
  const firstOwnerCache = (subjectId: string) =>
    mockQueryClient
      .getQueryCache()
      .getAll()
      .filter((query) =>
        String(query.meta?.protectedContentScope).startsWith(
          `article-widgets:article:${subjectId}:`,
        ),
      );
  expect(
    firstOwnerCache("reader").some(
      (query) => query.queryKey[0] === `${widgetPath}/${widgetId}`,
    ),
  ).toBe(true);

  const nextJwt = signIn("next-reader");
  mockLocked = true;
  view.rerender(mounted());
  expect(screen.queryByText("Only paid readers")).not.toBeInTheDocument();
  expect(await screen.findByText("Subscription required")).toBeVisible();
  await waitFor(() => expect(firstOwnerCache("reader")).toHaveLength(0));
  expect(
    firstOwnerCache("next-reader").some(
      (query) => query.queryKey[0] === `${widgetPath}/${widgetId}`,
    ),
  ).toBe(false);
  expect(
    new Headers(mockFetch.mock.lastCall?.[1].headers).get("Authorization"),
  ).toBe(`Bearer ${nextJwt}`);

  signOut();
  view.rerender(mounted());
  expect(screen.queryByText("Only paid readers")).not.toBeInTheDocument();
  await waitFor(() => expect(firstOwnerCache("next-reader")).toHaveLength(0));
});

it("cancels the pending widget request on logout and discards a late response", async () => {
  signIn();
  mockAuthorized = true;
  mockFilePlacements = [];
  const defaultFetch = mockFetch.getMockImplementation()!;
  let signal: AbortSignal | undefined;
  let resolveWidget: (response: Response) => void = () => undefined;
  mockFetch.mockImplementation((url, options) => {
    if (new URL(url).pathname !== `${widgetPath}/${widgetId}`)
      return defaultFetch(url, options);
    signal = options.signal ?? undefined;
    return new Promise((resolve) => {
      resolveWidget = resolve;
    });
  });
  const mounted = () => (
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />
  );
  const view = render(mounted());
  await waitFor(() => expect(signal?.aborted).toBe(false));

  signOut();
  view.rerender(mounted());
  await waitFor(() => expect(signal?.aborted).toBe(true));
  await act(async () => {
    resolveWidget(
      jsonResponse({
        id: widgetId,
        variant: "content-protected-rich",
        description: { en: "Late private text" },
      }),
    );
  });
  expect(screen.queryByText("Late private text")).not.toBeInTheDocument();
  expect(
    mockQueryClient
      .getQueryCache()
      .getAll()
      .filter((query) => query.meta?.protectedContentScope),
  ).toHaveLength(0);
});

it("offers the two linked products once each without requesting protected content", async () => {
  mockTiers = true;
  render(
    <Component
      {...props}
      blogModuleArticle={
        { id: "article", variant: "publication-with-private-content" } as any
      }
    />,
  );
  expect(screen.getAllByRole("link")).toHaveLength(2);
  expect(screen.getByRole("link", { name: "Базовая" })).toHaveAttribute(
    "href",
    "/ru/ecommerce/products/members",
  );
  expect(screen.getByRole("link", { name: "Расширенная" })).toHaveAttribute(
    "href",
    "/ru/ecommerce/products/pro",
  );
  expect(mockFetch).not.toHaveBeenCalled();
  expect(mockMetadata).not.toHaveBeenCalled();
});

it("renders an inline file only once and withdraws it when the role changes", async () => {
  signIn();
  mockAuthorized = mockInline = true;
  mockMetadata
    .mockResolvedValueOnce({ name: "inline.jpg", mimeType: "image/jpeg" })
    .mockRejectedValue(new Error("not found", { cause: 404 }));
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  expect(await screen.findByText("inline.jpg")).toBeVisible();
  await waitFor(() =>
    expect(screen.getByTestId("article-widget")).toHaveTextContent(
      "inline.jpg",
    ),
  );
  expect(screen.getAllByText("inline.jpg")).toHaveLength(1);
  mockRevoked = true;
  await act(async () => {
    await mockQueryClient.invalidateQueries({
      predicate: (query: { meta?: Record<string, unknown> }) =>
        Array.isArray(query.meta?.topics) &&
        query.meta.topics.includes("rbac.subjects-to-roles"),
    });
  });
  await waitFor(() => {
    expect(screen.queryByText("inline.jpg")).not.toBeInTheDocument();
    expect(screen.queryByText("Only paid readers")).not.toBeInTheDocument();
  });
});

it("reads each slider row and association by ID, dropping only denied branches on refresh", async () => {
  const jwt = signIn();
  mockAuthorized = true;
  mockFilePlacements = [];
  const fallback = mockFetch.getMockImplementation()!;
  const id = (n: number) =>
    `1997a911-f45f-4efb-8bdc-${String(n).padStart(12, "0")}`;
  const rows = new Map<string, unknown>();
  const denied = new Set<string>();
  function model(route: string, n: number, fields = {}) {
    rows.set(`${wb}/${route}/${id(n)}`, { id: id(n), ...fields });
  }
  function relation(route: string, links: [number, Record<string, string>][]) {
    rows.set(
      `${wb}/${route}`,
      links.map(([n], orderIndex) => ({ id: id(n), orderIndex })),
    );
    links.forEach(([n, fields], orderIndex) =>
      model(route, n, { orderIndex, ...fields }),
    );
  }
  relation("widgets-to-sliders", [
    [1, { widgetId, sliderId: id(2) }],
    [12, { widgetId: id(13), sliderId: id(14) }],
  ]);
  model("sliders", 2);
  relation("sliders-to-slides", [
    [3, { sliderId: id(2), slideId: id(4) }],
    [5, { sliderId: id(2), slideId: id(6) }],
  ]);
  model("slides", 4, { title: { en: "First slide" } });
  model("slides", 6, { title: { en: "Second slide" } });
  relation("slides-to-file-storage-module-files", []);
  relation("slides-to-buttons-arrays", [
    [7, { slideId: id(4), buttonsArrayId: id(8) }],
  ]);
  model("buttons-arrays", 8);
  relation("buttons-arrays-to-buttons", [
    [9, { buttonsArrayId: id(8), buttonId: id(10) }],
  ]);
  model("buttons", 10, { title: { en: "Open notes" }, url: "/notes" });
  relation("buttons-to-file-storage-module-files", []);
  mockFetch.mockImplementation(async (request, options) => {
    const { pathname } = new URL(request);
    if (denied.has(pathname)) return jsonResponse(null, 403);
    if (rows.has(pathname)) return jsonResponse(rows.get(pathname));
    return fallback(request, options);
  });
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  expect(await screen.findByText("Open notes")).toBeVisible();
  expect(screen.getByText("First slide")).toBeVisible();
  expect(screen.getByText("Second slide")).toBeVisible();
  const requests = mockFetch.mock.calls.map(([url]) => new URL(url).pathname);
  expect(requests).toEqual(expect.arrayContaining([...rows.keys()]));
  expect(requests).not.toContain(`${wb}/sliders/${id(14)}`);
  for (const [, options] of mockFetch.mock.calls) {
    expect(new Headers(options.headers).get("Authorization")).toBe(
      `Bearer ${jwt}`,
    );
    expect(options.cache).toBe("no-store");
  }
  async function revoke(path: string) {
    denied.add(path);
    await act(async () => {
      await mockQueryClient.invalidateQueries({ queryKey: [path] });
    });
  }
  await revoke(`${wb}/slides/${id(4)}`);
  await waitFor(() =>
    expect(screen.queryByText("First slide")).not.toBeInTheDocument(),
  );
  expect(screen.queryByText("Open notes")).not.toBeInTheDocument();
  expect(screen.getByText("Second slide")).toBeVisible();
  expect(screen.getByText("Subscription required")).toBeVisible();
  await revoke(`${wb}/sliders-to-slides/${id(5)}`);
  await waitFor(() =>
    expect(screen.queryByText("Second slide")).not.toBeInTheDocument(),
  );
  expect(screen.getByText("Only paid readers")).toBeVisible();
});
