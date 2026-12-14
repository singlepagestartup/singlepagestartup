/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { render, screen, waitFor } from "@testing-library/react";
import { Component } from "./index";
let mockAuthorized = false;
let mockSignedIn = false;
const mockRelationRead = jest.fn();
const mockFileRelationRead = jest.fn();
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
  api: { privateMediaMetadata: (...args: unknown[]) => mockMetadata(...args) },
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
  Component: () => <div>Subscription required</div>,
}));
jest.mock(
  "@sps/blog/relations/articles-to-website-builder-module-widgets/frontend/component",
  () => ({
    Component: (props: any) => {
      if (props.variant === "find") {
        mockRelationRead(props.apiProps);
        return props.children({
          data: [
            {
              id: "link",
              variant: "private",
              websiteBuilderModuleWidgetId: "widget",
            },
          ],
        });
      }
      return (
        <div data-testid="article-widget">
          {props.data.websiteBuilderModuleWidgetId}
        </div>
      );
    },
  }),
);
jest.mock(
  "@sps/blog/relations/articles-to-file-storage-module-files/frontend/component",
  () => ({
    Component: ({ variant, children, apiProps }: any) => {
      if (variant !== "find") return <>{children}</>;
      mockFileRelationRead(apiProps);
      return children({
        data: [{ id: "file-link", fileStorageModuleFileId: mockFileId }],
      });
    },
  }),
);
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
  mockAuthorized = false;
  mockSignedIn = false;
  mockRelationRead.mockClear();
  mockFileRelationRead.mockClear();
  mockMetadata.mockReset();
  mockQueryClient.clear();
});
it("does not mount widget readers when the client permission check denies access", async () => {
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  expect(await screen.findByText("Subscription required")).toBeVisible();
  expect(mockRelationRead).not.toHaveBeenCalled();
  expect(mockFileRelationRead).not.toHaveBeenCalled();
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
    else expect(mockRelationRead).not.toHaveBeenCalled();
    expect(mockMetadata).toHaveBeenCalledWith(
      expect.objectContaining({ target: ["files", mockFileId] }),
    );
    expect(mockFileRelationRead).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          filters: {
            and: [
              { column: "articleId", method: "eq", value: "article" },
              { column: "variant", method: "eq", value: "private" },
            ],
          },
        }),
      }),
    );
  },
);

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
it("reads the article's relations after client authorization and renders their normal variants", async () => {
  mockAuthorized = true;
  render(
    <Component {...props} blogModuleArticle={props.blogModuleArticle as any} />,
  );
  expect(await screen.findByTestId("article-widget")).toHaveTextContent(
    "widget",
  );
  expect(mockRelationRead).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [{ column: "articleId", method: "eq", value: "article" }],
      },
    },
  });
});
