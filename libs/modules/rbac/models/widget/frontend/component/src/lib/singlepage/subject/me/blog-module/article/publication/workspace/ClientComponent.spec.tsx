/** @jest-environment jsdom */
/**
 * BDD Suite: author confirmation for article deletion.
 * Given: the signed-in author sees two articles.
 * When: the author cancels deletion, then retries after an access conflict.
 * Then: the dialog explains the conflict and closes only after the selected article is deleted.
 */
import "@testing-library/jest-dom";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { queryClient } from "@sps/shared-frontend-client-api";
import { Component as Widget } from "@sps/rbac/models/widget/frontend/component";
import type { IModel as IWidget } from "@sps/rbac/models/widget/sdk/model";

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("client-only", () => ({}), { virtual: true });
const mockReplace = jest.fn();
let mockSignedIn = true;
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));
jest.mock(
  "@sps/rbac/relations/widgets-to-website-builder-module-widgets/frontend/component",
  () => ({
    Component: ({
      children,
      slots,
    }: {
      children: ReactNode | ((props: object) => ReactNode);
      slots?: { workPage?: { title?: boolean } };
    }) =>
      typeof children === "function" ? (
        children({ data: [{ id: "publication-frame" }] })
      ) : (
        <>
          {slots?.workPage?.title !== false && <h1>Frame title</h1>}
          {children}
        </>
      ),
  }),
);
jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: ({ children }: { children: (props: object) => unknown }) =>
    children({ authenticated: mockSignedIn, data: { id: "subject" } }),
}));
jest.mock("@sps/rbac/models/subject/sdk/model", () => ({
  ...jest.requireActual("@sps/rbac/models/subject/sdk/model"),
  clientHost: "https://public.test",
  serverHost: "https://internal.test",
}));
jest.mock("@sps/shared-frontend-client-utils", () => ({
  ...jest.requireActual("@sps/shared-frontend-client-utils"),
  saturateHeaders: () => ({ Authorization: "Bearer author" }),
}));

afterEach(() => {
  mockSignedIn = true;
  jest.restoreAllMocks();
  queryClient.clear();
});

function publicationApi(
  articles: string[],
  pending?: Promise<void>,
  profiles = [{ id: "profile", title: { en: "Author" } }],
) {
  const root = "https://public.test/api/rbac/subjects/subject";
  const profile = root + "/social-module/profiles/profile";
  const requests: string[] = [];
  const deleted: string[] = [];
  const respond = (data: unknown) =>
    new Response(JSON.stringify({ data }), {
      headers: { "Content-Type": "application/json" },
    });
  jest.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
    const method = init?.method;
    if (new Headers(init?.headers).get("Authorization") !== "Bearer author")
      throw new Error("Missing author session");
    if (method === "GET" && url === root + "/blog-module/articles/workspace") {
      return respond({ profiles, articles: [], article: null });
    }
    if (
      method === "GET" &&
      url === root + "/blog-module/articles/workspace?profileId=profile"
    ) {
      await pending;
      return respond({
        profiles,
        articles: articles
          .filter((id) => !deleted.includes(id))
          .map((id) => ({
            id,
            title: { en: id },
            updatedAt: "2026-12-10T00:00:00.000Z",
            variant: id === "first" ? "hidden" : "default",
            visibility: "private",
            productIds: id === "second" ? ["paid"] : [],
          })),
        article: null,
      });
    }
    if (method === "DELETE") {
      requests.push(String(url));
      if (url === profile + "/blog-module/articles/second?cascade=true") {
        if (requests.length === 1) {
          return new Response(JSON.stringify({ message: "Access conflict" }), {
            status: 409,
            headers: { "Content-Type": "application/json" },
          });
        }
        deleted.push("second");
        return respond({ id: "second" });
      }
    }
    throw new Error(`Unexpected request ${method} ${url}`);
  });
  return requests;
}

function renderWorkspace(
  language = "en",
  profileId: string | null = "profile",
) {
  const variant = "subject-me-blog-module-publication-workspace";
  render(
    <Widget
      variant={variant}
      language={language}
      isServer={false}
      dataSource="props"
      data={{ id: "publications", variant } as IWidget}
      socialModuleProfileId={profileId ?? undefined}
    />,
  );
}

it("opens the sole author’s list directly and keeps creation and editing on that profile", async () => {
  publicationApi(["first"]);
  renderWorkspace("en", null);
  const articles = await screen.findByRole("list", { name: "My publications" });
  expect(
    within(articles).getByRole("link", { name: /first.*Draft/ }),
  ).toHaveAttribute(
    "href",
    "/en/rbac/subjects/publications/profile/edit/first",
  );
  expect(screen.getByRole("link", { name: "New article" })).toHaveAttribute(
    "href",
    "/en/rbac/subjects/publications/profile/new",
  );
  expect(screen.queryByRole("combobox")).toBeNull();
});

const twoAuthors = [
  { id: "other", title: { en: "Other" } },
  { id: "profile", title: { en: "Author" } },
];

it("does not guess between multiple authors before showing article actions", async () => {
  publicationApi(["first"], undefined, twoAuthors);
  renderWorkspace("en", null);
  expect(
    await screen.findByRole("combobox", { name: "Author profile" }),
  ).toBeVisible();
  expect(screen.queryByRole("link", { name: "New article" })).toBeNull();
  expect(screen.queryByRole("list")).toBeNull();
});

it("does not repeat the author picker in the selected workspace", async () => {
  publicationApi(["first"], undefined, twoAuthors);
  renderWorkspace();
  expect(
    await screen.findByRole("link", { name: /first.*Draft/ }),
  ).toHaveAttribute(
    "href",
    "/en/rbac/subjects/publications/profile/edit/first",
  );
  expect(screen.queryByRole("combobox")).toBeNull();
});

/**
 * Given the account is waiting for its publication scope
 * When the selected profile resolves without articles
 * Then the one page heading remains in place and creation opens that profile.
 */
it("keeps a single heading and waits for profile access before offering creation", async () => {
  let resolve!: () => void;
  publicationApi(
    [],
    new Promise<void>((ready) => {
      resolve = ready;
    }),
  );
  renderWorkspace("ru");
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Загружаем публикации",
  );
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
    "Мои публикации",
  );
  expect(screen.queryByRole("link", { name: "Новая статья" })).toBeNull();
  resolve();
  const heading = await screen.findByRole("heading", {
    name: "Публикаций пока нет.",
  });
  expect(heading).toBeVisible();
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  const header = screen.getByRole("heading", { level: 1 }).closest("header")!;
  expect(
    within(header).getByRole("link", { name: "Новая статья" }),
  ).toHaveAttribute("href", "/ru/rbac/subjects/publications/profile/new");
  expect(screen.queryByRole("combobox")).toBeNull();
});

it("shows the heading and authentication links without exposing article actions to a guest", async () => {
  mockSignedIn = false;
  renderWorkspace();
  expect(
    await screen.findByRole("heading", { level: 1, name: "My publications" }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
    "href",
    "/en/rbac/subject/authentication/select-method",
  );
  expect(screen.queryByRole("link", { name: "New article" })).toBeNull();
  expect(screen.queryByRole("button", { name: /Delete article/ })).toBeNull();
});

it("keeps denied profiles read-only and links back to the profile picker", async () => {
  jest.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify({ message: "Forbidden" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    }),
  );
  renderWorkspace();
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "This profile is unavailable.",
  );
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect(
    screen.getByRole("link", { name: "Choose another profile" }),
  ).toHaveAttribute("href", "/en/rbac/subjects/publications");
  expect(screen.queryByRole("link", { name: "New article" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
});

it("allows retry after a transient loading error without exposing an unverified profile", async () => {
  const user = userEvent.setup();
  publicationApi(["first"]);
  jest.mocked(globalThis.fetch).mockResolvedValueOnce(
    new Response(JSON.stringify({ message: "Unavailable" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    }),
  );
  renderWorkspace();
  const retry = await screen.findByRole("button", { name: "Retry" });
  expect(screen.queryByRole("link", { name: "New article" })).toBeNull();
  await user.click(retry);
  expect(
    await screen.findByRole("link", { name: "New article" }),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: /first.*Draft/ })).toBeVisible();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("confirms the selected article and keeps the dialog open when access is ambiguous", async () => {
  const user = userEvent.setup();
  const requests = publicationApi(["first", "second"]);
  const variant = "subject-me-blog-module-publication-workspace";
  renderWorkspace();
  const trigger = await screen.findByRole("button", {
    name: "Delete article · second",
  });
  expect(
    screen.queryByRole("link", { name: "Publication products" }),
  ).toBeNull();
  const article = trigger.closest('[data-module="blog"][data-model="article"]');
  expect(article).toHaveAttribute("data-id", "second");
  expect(
    screen.getByRole("link", { name: /first.*Draft.*Private blocks/ }),
  ).toHaveAttribute(
    "href",
    "/en/rbac/subjects/publications/profile/edit/first",
  );
  expect(
    screen.getByRole("link", { name: /second.*Published.*Paid blocks/ }),
  ).toHaveAttribute(
    "href",
    "/en/rbac/subjects/publications/profile/edit/second",
  );
  expect(article).toHaveAttribute("data-variant", variant);
  await user.click(trigger);
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(requests).toEqual([]);
  await user.click(trigger);
  const dialog = screen.getByRole("alertdialog", { name: "Delete “second”?" });
  const confirm = within(dialog).getByRole("button", {
    name: "Delete article",
  });
  await user.click(confirm);
  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "Contact an administrator",
  );
  const target =
    "https://public.test/api/rbac/subjects/subject/social-module/profiles/profile/blog-module/articles/second?cascade=true";
  expect(requests).toEqual([target]);
  await user.click(confirm);
  await waitFor(() => expect(article).not.toBeInTheDocument());
  expect(requests).toEqual([target, target]);
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Delete article · first" }),
  ).toBeVisible();
});

it("opens the store workspace for a bookmarked publication products page", async () => {
  publicationApi([]);
  const variant = "subject-me-blog-module-publication-products";
  render(
    <Widget
      variant={variant}
      language="en"
      isServer={false}
      dataSource="props"
      data={{ id: "products", variant } as IWidget}
      socialModuleProfileId="profile"
    />,
  );

  await waitFor(() =>
    expect(mockReplace).toHaveBeenCalledWith("/en/crm/workspace"),
  );
});
