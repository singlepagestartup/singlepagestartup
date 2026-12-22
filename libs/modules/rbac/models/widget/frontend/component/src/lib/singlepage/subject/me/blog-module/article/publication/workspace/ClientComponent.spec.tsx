/** @jest-environment jsdom */
/**
 * BDD Suite: author confirmation for article deletion.
 * Given: the signed-in author sees two articles.
 * When: the author cancels deletion, then retries after an access conflict.
 * Then: the dialog explains the conflict and closes only after the selected article is deleted.
 */
import "@testing-library/jest-dom";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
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
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    publicationWorkspace: jest.fn(),
    publicationProducts: jest.fn(),
    deletePublication: jest.fn(),
  },
}));

it("confirms the selected article and keeps the dialog open when access is ambiguous", async () => {
  const user = userEvent.setup();
  const remove = jest.mocked(subjectApi.deletePublication);
  remove
    .mockRejectedValueOnce({ status: 409 })
    .mockResolvedValueOnce({ id: "second" });
  jest.mocked(subjectApi.publicationWorkspace).mockReturnValue({
    data: {
      profiles: [{ id: "profile", title: { en: "Author" } }],
      articles: ["first", "second"].map((id) => ({
        id,
        title: { en: id },
        updatedAt: "2026-12-10T00:00:00.000Z",
        visibility: "private",
      })),
      article: null,
    },
  } as unknown as ReturnType<typeof subjectApi.publicationWorkspace>);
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
  const trigger = screen.getByRole("button", {
    name: "Delete article · second",
  });
  const article = trigger.closest('[data-module="blog"][data-model="article"]');
  expect(article).toHaveAttribute("data-id", "second");
  expect(article).toHaveAttribute("data-variant", variant);
  await user.click(trigger);
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(remove).not.toHaveBeenCalled();
  await user.click(trigger);
  const dialog = screen.getByRole("alertdialog", { name: "Delete “second”?" });
  const confirm = within(dialog).getByRole("button", {
    name: "Delete article",
  });
  await user.click(confirm);
  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "Contact an administrator",
  );
  expect(remove).toHaveBeenCalledWith({
    id: "subject",
    socialModuleProfileId: "profile",
    articleId: "second",
  });
  await user.click(confirm);
  expect(remove).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

it("distinguishes the publication product from its store offer", () => {
  jest.mocked(subjectApi.publicationWorkspace).mockReturnValue({
    data: {
      profiles: [{ id: "profile", title: { en: "Author" } }],
      articles: [],
      article: null,
    },
  } as unknown as ReturnType<typeof subjectApi.publicationWorkspace>);
  jest.mocked(subjectApi.publicationProducts).mockReturnValue({
    data: {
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
    },
  } as unknown as ReturnType<typeof subjectApi.publicationProducts>);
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

  const product = screen
    .getByText("Reader pass")
    .closest('[data-module="ecommerce"][data-model="product"]');
  expect(product).toHaveAttribute("data-id", "product");
  expect(product).toHaveAttribute("data-variant", variant);
  expect(
    product?.closest('[data-relation="stores-to-products"]'),
  ).toHaveAttribute("data-id", "offer");
});
