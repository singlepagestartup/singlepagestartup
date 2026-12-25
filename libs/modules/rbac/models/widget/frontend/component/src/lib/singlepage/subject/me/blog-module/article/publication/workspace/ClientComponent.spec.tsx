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
jest.mock("next/navigation", () => ({ useRouter: () => ({}) }));
jest.mock(
  "@sps/rbac/relations/widgets-to-website-builder-module-widgets/frontend/component",
  () => ({
    Component: ({
      children,
    }: {
      children: ReactNode | ((props: object) => ReactNode);
    }) =>
      typeof children === "function"
        ? children({ data: [{ id: "publication-frame" }] })
        : children,
  }),
);
jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  Component: ({ children }: { children: (props: object) => unknown }) =>
    children({ authenticated: true, data: { id: "subject" } }),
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
  jest.restoreAllMocks();
  queryClient.clear();
});

function publicationApi(articles: string[]) {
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
    if (
      method === "GET" &&
      url === root + "/blog-module/publications?profileId=profile"
    ) {
      return respond({
        profiles: [{ id: "profile", title: { en: "Author" } }],
        articles: articles
          .filter((id) => !deleted.includes(id))
          .map((id) => ({
            id,
            title: { en: id },
            updatedAt: "2026-12-10T00:00:00.000Z",
            visibility: "private",
          })),
        article: null,
      });
    }
    if (method === "GET" && url === profile + "/publication-products") {
      return respond({
        products: [
          {
            productId: "product",
            offerId: "offer",
            storeId: "store",
            title: { en: "Reader pass" },
            type: "one_off",
            slug: "pass",
            prices: [],
          },
        ],
        stores: [],
        currencies: [],
      });
    }
    if (method === "DELETE") {
      requests.push(String(url));
      if (url === profile + "/publications/second?cascade=true") {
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

it("confirms the selected article and keeps the dialog open when access is ambiguous", async () => {
  const user = userEvent.setup();
  const requests = publicationApi(["first", "second"]);
  const variant = "subject-me-blog-module-publication-workspace";
  render(
    <Widget
      variant={variant}
      language="en"
      isServer={false}
      dataSource="props"
      data={{ id: "publications", variant } as IWidget}
      socialModuleProfileId="profile"
    />,
  );
  const trigger = await screen.findByRole("button", {
    name: "Delete article · second",
  });
  const article = trigger.closest('[data-module="blog"][data-model="article"]');
  expect(article).toHaveAttribute("data-id", "second");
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
    "https://public.test/api/rbac/subjects/subject/social-module/profiles/profile/publications/second?cascade=true";
  expect(requests).toEqual([target]);
  await user.click(confirm);
  await waitFor(() => expect(article).not.toBeInTheDocument());
  expect(requests).toEqual([target, target]);
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Delete article · first" }),
  ).toBeVisible();
});

it("distinguishes the publication product from its store offer", async () => {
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

  const product = (await screen.findByText("Reader pass")).closest(
    '[data-module="ecommerce"][data-model="product"]',
  );
  expect(product).toHaveAttribute("data-id", "product");
  expect(product).toHaveAttribute("data-variant", variant);
  expect(
    product?.closest('[data-relation="stores-to-products"]'),
  ).toHaveAttribute("data-id", "offer");
});
