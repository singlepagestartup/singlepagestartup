/** @jest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { Component as BlogModuleArticle } from "@sps/blog/models/article/frontend/component";
import { Component as Profile } from "@sps/social/models/profile/frontend/component";
import { api as clientApi } from "@sps/social/models/profile/sdk/client";
import type { IAuthorDetail } from "@sps/social/models/profile/sdk/model";
import { api as serverApi } from "@sps/social/models/profile/sdk/server";
import Server from "./server";

jest.mock("server-only", () => ({}));
jest.mock(
  "@sps/social/models/profile/frontend/component/src/lib/singlepage/variants",
  () => ({
    variants: { "author-overview-default": jest.requireActual(".").Component },
  }),
);
jest.mock(
  "@sps/social/models/profile/frontend/component/src/lib/startup/variants",
  () => ({
    variants: {
      "chat-profile-avatar": ({
        data,
        dataSource,
        file,
      }: {
        data: { id: string };
        dataSource: string;
        file: { file: string };
      }) => (
        <span data-testid="startup-avatar" data-source={dataSource}>
          {data.id} {file.file}
        </span>
      ),
    },
  }),
);
jest.mock("@sps/social/models/profile/sdk/client", () => ({
  Provider: ({ children }: any) => children,
  api: { findById: jest.fn(), authorFindById: jest.fn(), find: jest.fn() },
}));
jest.mock("@sps/social/models/profile/sdk/server", () => ({
  api: { findById: jest.fn(), authorFindById: jest.fn(), find: jest.fn() },
}));
jest.mock("@sps/blog/models/article/frontend/component", () => ({
  Component: jest.fn(),
}));
jest.mock("@sps/ecommerce/models/product/frontend/component", () => ({
  Component: () => null,
}));

const firstArticle = {
  id: "first",
  slug: "first-article",
  title: { en: "First article" },
  subtitle: {},
  createdAt: new Date(),
};
const secondArticle = {
  ...firstArticle,
  id: "second",
  slug: "second-article",
  title: { en: "Second article" },
};
const author = {
  id: "61ed455d-8cce-458f-9992-a12e1fcb449a",
  title: { en: "Public author" },
  subtitle: {},
  description: {},
  avatar: {
    id: "avatar",
    file: "/avatar.webp",
    mimeType: "image/webp",
    extension: "webp",
    alt: {},
    title: {},
    width: 200,
    height: 200,
  },
  articleCount: 2,
  productCount: 0,
  articles: [secondArticle, firstArticle],
  products: [],
} satisfies IAuthorDetail;
const props = {
  isServer: false,
  language: "en",
  variant: "author-overview-default",
  profileId: author.id,
} as const;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(clientApi.authorFindById).mockReturnValue({
    data: author,
    isPending: false,
  } as any);
  jest
    .mocked(BlogModuleArticle)
    .mockImplementation((props: any) =>
      props.variant === "find" ? (
        props.children({ data: [firstArticle, secondArticle] })
      ) : (
        <a href={"/en/blog/articles/" + props.data.slug}>
          {props.data.title.en}
        </a>
      ),
    );
});
afterEach(cleanup);

it("uses the public author data, displays its avatar, and keeps its article order", () => {
  render(<Profile {...props} />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
    "Public author",
  );
  expect(screen.getByTestId("startup-avatar").getAttribute("data-source")).toBe(
    "props",
  );
  expect(screen.getByTestId("startup-avatar").textContent).toContain(
    "/avatar.webp",
  );
  expect(
    screen.getAllByRole("link").map((link) => link.getAttribute("href")),
  ).toEqual([
    "/en/blog/articles/second-article",
    "/en/blog/articles/first-article",
  ]);
  expect(BlogModuleArticle).toHaveBeenCalledWith(
    expect.objectContaining({
      variant: "find",
      apiProps: {
        params: {
          filters: {
            and: [
              { column: "id", method: "inArray", value: ["second", "first"] },
              { column: "variant", method: "ne", value: "hidden" },
            ],
          },
        },
      },
    }),
    undefined,
  );
  expect(clientApi.authorFindById).toHaveBeenCalledWith(
    expect.objectContaining({ id: author.id }),
  );
  expect(clientApi.findById).not.toHaveBeenCalled();
  expect(clientApi.find).not.toHaveBeenCalled();
});

it("loads the public DTO on the server and handles an absent author", async () => {
  jest.mocked(serverApi.authorFindById).mockResolvedValueOnce(author);
  const view = await Server({ ...props, isServer: true });
  expect(serverApi.authorFindById).toHaveBeenCalledWith({
    id: author.id,
    options: { credentials: "omit" },
  });
  expect(view?.props.data).toBe(author);
  expect(serverApi.findById).not.toHaveBeenCalled();
  jest.mocked(serverApi.authorFindById).mockResolvedValueOnce(null);
  await expect(Server({ ...props, isServer: true })).resolves.toBeNull();
});

it("renders an already loaded author in props mode and skips reading without an ID", () => {
  const view = render(<Profile {...props} dataSource="props" data={author} />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
    "Public author",
  );
  view.rerender(<Profile {...props} profileId="" />);
  expect(view.container.innerHTML).toBe("");
  expect(clientApi.authorFindById).not.toHaveBeenCalled();
});
