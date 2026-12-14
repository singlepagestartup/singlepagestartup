/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { act, render, screen, waitFor } from "@testing-library/react";
import { Component } from "./index";
jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  articleAccessTopics: ["rbac.subjects-to-roles"],
  publicationProductLimit: 100,
}));
jest.mock("@sps/blog/models/article/sdk/model", () => ({
  privatePublicationArticleVariant: "publication-with-private-content",
}));
let mockProduct = false;
let mockTiers = false;
let mockAuthorized = false;
let mockLocked = false;
let mockRevoked = false;
let mockSignedIn = false;
let mockFilePlacements: Array<{ id: string; fileStorageModuleFileId: string }>;
const mockRelationRead = jest.fn();
const mockFileListing = jest.fn();
const mockMetadata = jest.fn();
const mockFileId = "a0c743fc-39a4-4d85-9b18-d9880e4e6d50";
const mockQueryClient = new (jest.requireActual(
  "@tanstack/react-query",
).QueryClient)();
jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  Provider: ({ children }: any) => <>{children}</>,
  get queryClient() {
    return mockQueryClient;
  },
  api: {
    blogArticlePrivateFilePlacements: (props: unknown) => {
      mockFileListing(props);
      return {
        isPending: false,
        isError: false,
        data: { placements: mockFilePlacements },
      };
    },
    blogArticlePrivateWidgets: (props: unknown) => {
      mockRelationRead(props);
      return {
        isPending: false,
        isError: mockRevoked,
        error: mockRevoked ? { status: 403 } : null,
        data: {
          locked: mockLocked,
          widgets: mockAuthorized
            ? [
                {
                  placement: { id: "link" },
                  widget: {
                    id: "widget",
                    description: { en: "Only paid readers" },
                  },
                },
              ]
            : [],
        },
      };
    },
    privateMediaMetadata: (...args: unknown[]) => mockMetadata(...args),
  },
  privateMediaPath: (target: string[]) =>
    `/api/private-media/${target.join("/")}`,
}));
jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: ({ children, fallback, variant }: any) => {
    if (variant === "authentication-me-default") {
      return mockSignedIn
        ? children({ data: { id: "reader" }, authenticated: true })
        : fallback;
    }
    return mockAuthorized ? children : fallback;
  },
}));
jest.mock("@sps/blog/models/article/frontend/component", () => ({
  Component: ({ actionHref, accessActions }: any) =>
    accessActions ? (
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
  Component: ({ data, variant, dataSource }: any) => {
    if (variant !== "content-protected-rich" || dataSource !== "props")
      throw new Error("No public lookup for protected widgets");
    return <p>{data.description.en}</p>;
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
beforeEach(() => {
  mockProduct = false;
  mockTiers = false;
  mockAuthorized = false;
  mockRevoked = false;
  mockLocked = false;
  mockSignedIn = false;
  mockFilePlacements = [
    { id: "file-link", fileStorageModuleFileId: mockFileId },
  ];
  mockRelationRead.mockClear();
  mockFileListing.mockClear();
  mockMetadata.mockReset();
  mockQueryClient.clear();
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
  expect(mockRelationRead).not.toHaveBeenCalled();
  expect(mockMetadata).not.toHaveBeenCalled();
});
it("retains the catalogue link for an existing role-managed article", async () => {
  mockSignedIn = true;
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
  expect(mockRelationRead).not.toHaveBeenCalled();
  expect(mockFileListing).not.toHaveBeenCalled();
  expect(mockMetadata).not.toHaveBeenCalled();
  expect(screen.queryByTestId("article-widget")).not.toBeInTheDocument();
});

it.each([false, true])(
  "shows an authorized file and preserves separately authorized widgets (%s)",
  async (widgetsAllowed) => {
    mockSignedIn = true;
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
      expect(screen.getByTestId("article-widget")).toBeVisible();
    else expect(screen.queryByTestId("article-widget")).not.toBeInTheDocument();
    expect(mockMetadata).toHaveBeenCalledWith(
      expect.objectContaining({ target: ["files", mockFileId] }),
    );
    expect(mockFileListing).toHaveBeenCalledWith({ articleId: "article" });
  },
);

it("keeps the offer and requests no file metadata when Subject returns no placements", async () => {
  mockSignedIn = true;
  mockFilePlacements = [];
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );

  expect(await screen.findByText("Subscription required")).toBeVisible();
  expect(mockFileListing).toHaveBeenCalledWith({ articleId: "article" });
  expect(mockMetadata).not.toHaveBeenCalled();
});

it("drops a file after a role change invalidates its access metadata", async () => {
  mockSignedIn = true;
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
  mockSignedIn = true;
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
it("uses the authorized body and discards stale text after a denial", async () => {
  mockSignedIn = true;
  mockAuthorized = true;
  mockMetadata.mockRejectedValue(new Error("not found", { cause: 404 }));
  const view = render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  expect(await screen.findByTestId("article-widget")).toHaveTextContent(
    "Only paid readers",
  );
  expect(mockRelationRead).toHaveBeenCalledWith({ articleId: "article" });
  mockRevoked = true;
  view.rerender(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  await waitFor(() =>
    expect(screen.queryByText("Only paid readers")).not.toBeInTheDocument(),
  );
  expect(await screen.findByText("Subscription required")).toBeVisible();
});

it("keeps a locked continuation when only the file grant is present", async () => {
  mockSignedIn = true;
  mockLocked = true;
  mockMetadata.mockResolvedValue({
    name: "public-to-my-role.mp4",
    mimeType: "video/mp4",
  });
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  expect(await screen.findByText("public-to-my-role.mp4")).toBeVisible();
  expect(screen.getByText("Subscription required")).toBeVisible();
  expect(screen.queryByTestId("article-widget")).toBeNull();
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
  expect(mockRelationRead).not.toHaveBeenCalled();
  expect(mockMetadata).not.toHaveBeenCalled();
});
