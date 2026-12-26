/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  Provider,
  queryClient as mockQueryClient,
} from "@sps/shared-frontend-client-api";
import { api as websiteBuilderModuleFeatureApi } from "@sps/website-builder/models/feature/sdk/client";
import { Component } from "./index";
import Server from "./server";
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
  privateContentArticleVariant: "overview-with-private-content-default",
  privatePublicationArticleVariant: "publication-with-private-content",
}));
let mockInline = false;
let mockMaterialFile = false;
let mockProduct = false;
let mockTiers = false;
let mockAuthorized = false;
let mockLocked = false;
let mockRevoked = false;
let mockDeniedSecondPlacement = false;
let mockSubjectId: string | null;
let mockHasIdentity: boolean;
let mockWidgetError: number | undefined;
let mockFilePlacements: Array<{ id: string; fileStorageModuleFileId: string }>;
const filePlacementPath = "/api/blog/articles-to-file-storage-module-files";
const filePlacementId = "9df3458c-5fd6-40de-8291-5b214ad4a778";
let mockFilePermissionDenied: boolean;
const mockMetadata = jest.fn();
const mockFileId = "a0c743fc-39a4-4d85-9b18-d9880e4e6d50";
const filePath = `/api/file-storage/files/${mockFileId}`;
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
    serverHost: "http://guest.test",
    route: "/api/blog/articles-to-website-builder-module-widgets",
    privateArticleWidgetPlacementVariant: "private",
  }),
);
jest.mock(
  "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model",
  () => ({
    clientHost: "http://api.test",
    route: "/api/blog/articles-to-file-storage-module-files",
    isPrivateArticleFileVariant: jest.requireActual(
      "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model",
    ).isPrivateArticleFileVariant,
  }),
);
jest.mock("@sps/file-storage/models/file/sdk/model", () => ({
  clientHost: "http://api.test",
  route: "/api/file-storage/files",
}));
jest.mock("@sps/website-builder/models/widget/sdk/model", () => ({
  clientHost: "http://api.test",
  serverHost: "http://guest.test",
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
    blogArticleWidgetContent: jest.requireActual(
      "@sps/rbac/models/subject/sdk/client/src/lib/singlepage/blog-module/article/widget-content",
    ).blogArticleWidgetContent,
  },
  privateMediaPath: (target: string[]) =>
    `/api/private-media/${target.join("/")}`,
}));
jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: ({ children, fallback, variant }: any) => {
    if (variant === "authentication-me-default") {
      return mockSubjectId
        ? children({
            data: { id: mockSubjectId },
            authenticated: mockHasIdentity,
          })
        : fallback;
    }
    return mockAuthorized ? children : fallback;
  },
}));
jest.mock("@sps/blog/models/article/frontend/component", () => ({
  Component: (props: any) => {
    if (props.accessActions || props.actionProduct) {
      const { Component: PrivateContent } = jest.requireActual(
        "@sps/blog/models/article/frontend/component/src/lib/singlepage/private-content-default",
      );
      return <PrivateContent {...props} />;
    }
    return props.access === "error" ? (
      <button onClick={props.onRetry}>Retry</button>
    ) : (
      <a href={props.actionHref}>Subscription required</a>
    );
  },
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
              (ecommerceModuleProductId, index) => ({
                id: "tier-" + index,
                ecommerceModuleProductId,
              }),
            )
          : mockProduct
            ? [{ id: "membership", ecommerceModuleProductId: "paid" }]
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
      if (props.variant !== props.data.variant || props.dataSource !== "props")
        throw new Error("No public lookup for protected placements");
      return <div data-testid="article-widget">{props.children}</div>;
    },
  }),
);
jest.mock("@sps/website-builder/models/widget/frontend/component", () => ({
  Component: ({ data, variant, dataSource, material, media }: any) => {
    if (variant !== data.variant || dataSource !== "props")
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
jest.mock(
  "@sps/blog/relations/articles-to-file-storage-module-files/frontend/component",
  () =>
    jest.requireActual(
      "@sps/blog/relations/articles-to-file-storage-module-files/frontend/component/src/lib/singlepage/private",
    ),
);
const props = {
  isServer: false,
  variant: "me-blog-module-article-private-content-default",
  language: "ru",
  blogModuleArticle: {
    id: "article",
    variant: "overview-with-private-content-default",
  },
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
  mockMaterialFile = false;
  mockProduct = false;
  mockTiers = false;
  mockAuthorized = false;
  mockRevoked = false;
  mockLocked = false;
  mockDeniedSecondPlacement = false;
  mockWidgetError = undefined;
  signOut();
  mockFilePlacements = [
    { id: filePlacementId, fileStorageModuleFileId: mockFileId },
  ];
  mockFilePermissionDenied = false;
  mockHasIdentity = true;
  mockMetadata.mockReset();
  mockQueryClient.clear();
  mockFetch.mockReset();
  mockFetch.mockImplementation(async (request) => {
    switch (new URL(request).pathname) {
      case filePlacementPath:
        return jsonResponse(
          mockFilePlacements.map(({ id }, orderIndex) => ({ id, orderIndex })),
        );
      case `${filePlacementPath}/${filePlacementId}`:
        return mockFilePermissionDenied
          ? jsonResponse(null, 403)
          : jsonResponse({
              ...mockFilePlacements[0],
              articleId: "article",
              variant: mockMaterialFile ? "publication-private" : "private",
            });
      case filePath: {
        const file = await mockMetadata();
        return typeof file === "number"
          ? jsonResponse(null, file)
          : jsonResponse({
              id: mockFileId,
              adminTitle: file.name,
              mimeType: file.mimeType,
            });
      }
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
          variant: "publication-private",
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
  const membership = await screen.findByRole("link");
  expect(membership).toHaveAttribute("data-id", "paid");
  expect(
    membership.closest(
      '[data-relation="articles-to-ecommerce-module-products"]',
    ),
  ).toHaveAttribute("data-id", "membership");
  expect(membership).toHaveAttribute("href", "/ru/ecommerce/products/members");
  expect(mockFetch).not.toHaveBeenCalled();
  expect(mockMetadata).not.toHaveBeenCalled();
});
it("offers the access product at each locked block without repeating it in the footer", async () => {
  mockProduct = true;
  const article = {
    ...props.blogModuleArticle,
    variant: "publication-with-private-content",
  } as any;
  render(
    <>
      <Component {...props} blogModuleArticle={article} orderIndex={0} />
      <p>Free interlude</p>
      <Component {...props} blogModuleArticle={article} orderIndex={4} />
      <Component
        {...props}
        blogModuleArticle={article}
        inlineIndices={[0, 4]}
      />
    </>,
  );
  const links = await screen.findAllByRole("link");
  expect(links.map((link) => link.getAttribute("href"))).toEqual([
    "/ru/ecommerce/products/members",
    "/ru/ecommerce/products/members",
  ]);
  expect(mockFetch).not.toHaveBeenCalled();
  expect(mockMetadata).not.toHaveBeenCalled();
});
it("requests permitted content with an anonymous Subject JWT and no identity", async () => {
  const jwt = signIn("visitor");
  mockHasIdentity = false;
  mockAuthorized = true;
  mockMetadata.mockResolvedValue({
    name: "shared.pdf",
    mimeType: "application/pdf",
  });
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  expect(await screen.findByText("Only paid readers")).toBeVisible();
  expect(await screen.findByText("shared.pdf")).toBeVisible();
  expect(screen.queryByText("Subscription required")).not.toBeInTheDocument();
  for (const [, options] of mockFetch.mock.calls) {
    expect(new Headers(options.headers).get("Authorization")).toBe(
      `Bearer ${jwt}`,
    );
  }
});

it("offers the linked product once on a 403 for a guest and avoids the file endpoint when the placement is denied", async () => {
  signIn("visitor");
  mockHasIdentity = false;
  mockAuthorized = mockRevoked = mockProduct = mockFilePermissionDenied = true;
  render(
    <Component
      {...props}
      blogModuleArticle={
        { id: "article", variant: "publication-with-private-content" } as any
      }
    />,
  );
  expect(await screen.findByRole("link")).toHaveAttribute(
    "href",
    "/ru/ecommerce/products/members",
  );
  await waitFor(() =>
    expect(
      mockFetch.mock.calls.some(
        ([url]) => new URL(url).pathname === `${widgetPath}/${widgetId}`,
      ),
    ).toBe(true),
  );
  expect(mockMetadata).not.toHaveBeenCalled();
  expect(screen.queryByText("Only paid readers")).not.toBeInTheDocument();
  expect(screen.getAllByRole("link")).toHaveLength(1);
});

it("offers a retry instead of a subscription for a file metadata outage", async () => {
  signIn();
  mockMetadata
    .mockResolvedValueOnce(503)
    .mockResolvedValue({ name: "retry.pdf", mimeType: "application/pdf" });
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  const button = await screen.findByRole("button", { name: "Retry" });
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  await act(async () => button.click());
  expect(await screen.findByText("retry.pdf")).toBeVisible();
});

it("retains the catalogue link for an existing role-managed article", async () => {
  signIn();
  mockMetadata.mockResolvedValue(404);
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
it("waits for the initial Subject before requesting any protected details", async () => {
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  expect(await screen.findByText("Subscription required")).toBeVisible();
  expect(mockFetch).not.toHaveBeenCalled();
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

    fireEvent.click(
      await screen.findByRole("button", { name: "Воспроизвести lesson.mp4" }),
    );
    const video = screen.getByLabelText("lesson.mp4");
    const file = video.closest(
      '[data-module="file-storage"][data-model="file"]',
    );
    expect(file).toHaveAttribute("data-id", mockFileId);
    expect(
      file?.closest('[data-relation="articles-to-file-storage-module-files"]'),
    ).toHaveAttribute("data-id", filePlacementId);
    expect(video).toHaveAttribute(
      "src",
      `/api/private-media/files/${mockFileId}`,
    );
    expect(video).toHaveAttribute("controlslist", "nodownload");
    expect(screen.queryByText("Subscription required")).not.toBeInTheDocument();
    if (widgetsAllowed)
      expect(await screen.findByTestId("article-widget")).toBeVisible();
    else expect(screen.queryByTestId("article-widget")).not.toBeInTheDocument();
    const requests = mockFetch.mock.calls.map(([url]) => new URL(url));
    const list = requests.find(
      ({ pathname }) => pathname === filePlacementPath,
    );
    expect(list?.searchParams.get("filters[and][0][column]")).toBe("articleId");
    expect(list?.searchParams.get("filters[and][0][value]")).toBe("article");
    expect(requests.map(({ pathname }) => pathname)).toEqual(
      expect.arrayContaining([
        `${filePlacementPath}/${filePlacementId}`,
        filePath,
      ]),
    );
  },
);

it("keeps the offer and requests no file metadata when Blog returns no file placements", async () => {
  signIn();
  mockFilePlacements = [];
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );

  expect(await screen.findByText("Subscription required")).toBeVisible();
  expect(
    mockFetch.mock.calls.some(
      ([url]) => new URL(url).pathname === filePlacementPath,
    ),
  ).toBe(true);
  expect(mockMetadata).not.toHaveBeenCalled();
});

it("drops a file after a role change invalidates its access metadata", async () => {
  signIn();
  mockMetadata
    .mockResolvedValueOnce({ name: "exclusive.mp4", mimeType: "video/mp4" })
    .mockResolvedValue(404);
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
  mockMetadata.mockResolvedValue(403);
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
  mockMetadata.mockResolvedValue(404);
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  expect(await screen.findByTestId("article-widget")).toHaveTextContent(
    "Only paid readers",
  );
  const urls = mockFetch.mock.calls
    .map(([url]) => new URL(url))
    .filter(
      ({ pathname }) =>
        !pathname.startsWith(filePlacementPath) && pathname !== filePath,
    );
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
  mockMetadata.mockResolvedValue(404);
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
    filePlacementPath,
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
  expect(screen.getByRole("link", { name: /Базовая/ })).toHaveAttribute(
    "href",
    "/ru/ecommerce/products/members",
  );
  const advanced = screen.getByRole("link", { name: /Расширенная/ });
  expect(advanced).toHaveAttribute("data-id", "advanced");
  const placements = advanced
    .closest("li")
    ?.querySelectorAll(
      '[data-relation="articles-to-ecommerce-module-products"]',
    );
  expect(
    Array.from(placements ?? [], (node) => node.getAttribute("data-id")),
  ).toEqual(["tier-1", "tier-2"]);
  expect(advanced).toHaveAttribute("href", "/ru/ecommerce/products/pro");
  expect(mockFetch).not.toHaveBeenCalled();
  expect(mockMetadata).not.toHaveBeenCalled();
});

it("does not turn a replaced section file into a standalone attachment", async () => {
  signIn();
  mockAuthorized = mockMaterialFile = true;
  mockMetadata.mockResolvedValue({
    name: "replaced.jpg",
    mimeType: "image/jpeg",
  });
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  expect(await screen.findByTestId("article-widget")).toBeVisible();
  expect(screen.queryByText("replaced.jpg")).not.toBeInTheDocument();
});

it.each([false, true])(
  "renders an inline file only once and withdraws it when the role changes (material placement %s)",
  async (material) => {
    mockMaterialFile = material;
    signIn();
    mockAuthorized = mockInline = true;
    mockMetadata
      .mockResolvedValueOnce({ name: "inline.jpg", mimeType: "image/jpeg" })
      .mockResolvedValue(404);
    render(
      <Component
        {...props}
        blogModuleArticle={props.blogModuleArticle as any}
      />,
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
  },
);

function mockPublicationMaterial() {
  const jwt = signIn();
  mockAuthorized = true;
  mockFilePlacements = [];
  const fallback = mockFetch.getMockImplementation()!;
  const id = (n: number) =>
    `1997a911-f45f-4efb-8bdc-${String(n).padStart(12, "0")}`;
  const rows = new Map<string, unknown>();
  const denied = new Set<string>();
  function model(route: string, n: number, fields = {}) {
    rows.set(`${wb}/${route}/${id(n)}`, {
      id: id(n),
      variant: "publication-private",
      ...fields,
    });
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
  mockFetch.mockImplementation(async (request, options) => {
    const { pathname } = new URL(request);
    if (denied.has(pathname)) return jsonResponse(null, 403);
    if (rows.has(pathname)) return jsonResponse(rows.get(pathname));
    return fallback(request, options);
  });
  return { jwt, rows, denied, id, model, relation };
}

it("keeps the author’s features when a readable slider link or its target has another variant", async () => {
  const { id, model, relation } = mockPublicationMaterial();
  relation("widgets-to-sliders", [
    [1, { widgetId, sliderId: id(2), variant: "default" }],
    [3, { widgetId, sliderId: id(4) }],
  ]);
  model("sliders", 2);
  model("sliders", 4, { variant: "default" });
  relation("sliders-to-slides", [
    [5, { sliderId: id(2), slideId: id(6) }],
    [7, { sliderId: id(4), slideId: id(6) }],
  ]);
  model("slides", 6, { title: { en: "Other slider" } });
  relation("slides-to-file-storage-module-files", []);
  relation("slides-to-buttons-arrays", []);
  relation("widgets-to-features", [
    [8, { widgetId, featureId: id(9) }],
    [10, { widgetId, featureId: id(9) }],
  ]);
  model("features", 9, { title: { en: "Feature" } });
  const detail = websiteBuilderModuleFeatureApi.findByIdQuery;
  const override = jest
    .spyOn(websiteBuilderModuleFeatureApi, "findByIdQuery")
    .mockImplementation((props) => {
      const query = detail(props);
      return {
        ...query,
        async queryFn(context) {
          const feature = await query.queryFn(context);
          return (
            feature && {
              ...feature,
              title: { ...feature.title, en: "Author feature" },
            }
          );
        },
      };
    });
  relation("features-to-file-storage-module-files", []);
  relation("features-to-buttons-arrays", []);
  try {
    render(
      <Component
        {...props}
        blogModuleArticle={props.blogModuleArticle as any}
      />,
    );
    expect((await screen.findAllByText("Author feature"))[0]).toBeVisible();
    expect(screen.queryByText("Other slider")).not.toBeInTheDocument();
    const urls = mockFetch.mock.calls.map(([url]) => new URL(url));
    const paths = urls.map(({ pathname }) => pathname);
    expect(paths).not.toContain(`${wb}/sliders/${id(2)}`);
    expect(paths).not.toContain(`${wb}/sliders-to-slides`);
    expect(
      paths.filter((path) => path === `${wb}/features/${id(9)}`),
    ).toHaveLength(1);
    const list = urls.find(
      ({ pathname }) => pathname === `${wb}/widgets-to-features`,
    );
    expect(list?.searchParams.get("filters[and][1][column]")).toBe("variant");
    expect(list?.searchParams.get("filters[and][1][value]")).toBe(
      "publication-private",
    );
  } finally {
    override.mockRestore();
  }
});

it("reads each slider row and association by ID, dropping only denied branches on refresh", async () => {
  const { jwt, rows, denied, id, model, relation } = mockPublicationMaterial();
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

it.each([200, 403, 503])(
  "keeps the first public block on the server and retries an inaccessible default block on the client (server status %s)",
  async (status) => {
    const jwt = signIn("visitor");
    mockHasIdentity = false;
    mockFilePlacements = [];
    const fallback = mockFetch.getMockImplementation()!;
    const secondWidget = "9ac32ce7-a6ae-4a46-8695-3738e539184c";
    mockFetch.mockImplementation(async (request, options) => {
      const url = new URL(request);
      const server = url.host === "guest.test";
      if (server) {
        expect(options.credentials).toBe("omit");
        expect(new Headers(options.headers).has("Authorization")).toBe(false);
      } else {
        expect(new Headers(options.headers).get("Authorization")).toBe(
          `Bearer ${jwt}`,
        );
      }
      switch (url.pathname) {
        case placementPath:
          return jsonResponse([
            { id: placementId, orderIndex: 0 },
            { id: otherPlacementId, orderIndex: 1 },
          ]);
        case `${placementPath}/${placementId}`:
          return jsonResponse({
            id: placementId,
            articleId: "article",
            variant: "default",
            orderIndex: 0,
            websiteBuilderModuleWidgetId: widgetId,
          });
        case `${placementPath}/${otherPlacementId}`:
          return jsonResponse({
            id: otherPlacementId,
            articleId: "article",
            variant: "default",
            orderIndex: 1,
            websiteBuilderModuleWidgetId: secondWidget,
          });
        case `${widgetPath}/${widgetId}`:
          return jsonResponse({
            id: widgetId,
            variant: "content-rich",
            description: { en: "Visible on the server" },
          });
        case `${widgetPath}/${secondWidget}`:
          return server && status !== 200
            ? jsonResponse(null, status)
            : jsonResponse({
                id: secondWidget,
                variant: "content-rich",
                description: { en: "Second block" },
              });
        default:
          return fallback(request, options);
      }
    });
    const output = await Server({
      ...props,
      isServer: true,
      blogModuleArticle: { id: "article", variant: "default" } as any,
    });
    expect(mockFetch.mock.calls.map(([url]) => new URL(url).pathname)).toEqual(
      expect.arrayContaining([
        placementPath,
        `${placementPath}/${placementId}`,
        `${placementPath}/${otherPlacementId}`,
        `${widgetPath}/${widgetId}`,
        `${widgetPath}/${secondWidget}`,
      ]),
    );
    expect(JSON.stringify(output)).toContain("Visible on the server");
    if (status !== 200)
      expect(JSON.stringify(output)).not.toContain("Second block");
    render(<Provider>{output}</Provider>);
    expect(await screen.findByText("Second block")).toBeVisible();
    expect(screen.getAllByText("Visible on the server")).toHaveLength(1);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    const clientPaths = mockFetch.mock.calls
      .map(([url]) => new URL(url))
      .filter(({ host }) => host === "api.test")
      .map(({ pathname }) => pathname);
    if (status === 200) expect(clientPaths).toHaveLength(0);
    else {
      expect(clientPaths).toContain(`${widgetPath}/${secondWidget}`);
      expect(clientPaths).not.toContain(`${placementPath}/${placementId}`);
      expect(clientPaths).not.toContain(`${widgetPath}/${widgetId}`);
    }
  },
);
