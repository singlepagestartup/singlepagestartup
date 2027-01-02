/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { Stores } from "./Stores";

jest.mock("@sps/social/models/profile/frontend/component", () => ({
  Component: () => null,
}));
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: { ecommerceModuleStoreFind: jest.fn() },
}));

const useStores = jest.mocked(subjectApi.ecommerceModuleStoreFind);

it("links each listed store to its overview and shows both counts", () => {
  useStores.mockReturnValue({
    isSuccess: true,
    data: [
      {
        id: "one",
        slug: "studio",
        title: "Студия",
        variants: ["owner"],
        productCount: 3,
        employeeCount: 0,
      },
      {
        id: "two",
        slug: "shop",
        title: "Магазин",
        variants: ["crm-manager"],
        productCount: 0,
        employeeCount: 2,
      },
    ],
  } as unknown as ReturnType<typeof useStores>);

  render(<Stores subjectId="owner" language="ru" />);

  expect(useStores).toHaveBeenCalledWith({ id: "owner" });
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Создать компанию" }),
  ).toHaveAttribute("href", "/ru/crm/workspace/new");
  const studio = screen.getByRole("link", { name: "Студия" });
  expect(
    studio.closest('[data-module="ecommerce"][data-model="store"]'),
  ).toHaveAttribute("data-id", "one");
  expect(studio).toHaveAttribute("href", "/ru/ecommerce/stores/studio");
  expect(studio).toHaveAccessibleDescription("Товары 3 Сотрудники 0");
  const shop = screen.getByRole("link", { name: "Магазин" });
  expect(shop).toHaveAttribute("href", "/ru/ecommerce/stores/shop");
  expect(shop).toHaveAccessibleDescription("Товары 0 Сотрудники 2");
});

it("offers creation in the current language when the list is empty", () => {
  useStores.mockReturnValue({
    isSuccess: true,
    data: [],
  } as unknown as ReturnType<typeof useStores>);
  render(<Stores subjectId="owner" language="en" />);

  expect(screen.getByText("You do not have any companies yet.")).toBeVisible();
  expect(screen.getByRole("link", { name: "Create company" })).toHaveAttribute(
    "href",
    "/en/crm/workspace/new",
  );
});

it("keeps the title, creation and retry accessible on a failed request", () => {
  const refetch = jest.fn();
  useStores.mockReturnValue({ isError: true, refetch } as unknown as ReturnType<
    typeof useStores
  >);
  render(<Stores subjectId="owner" language="ru" />);
  expect(
    screen.getByRole("heading", { level: 1, name: "Компании" }),
  ).toBeVisible();
  expect(
    screen.getByRole("link", { name: "Создать компанию" }),
  ).toHaveAttribute("href", "/ru/crm/workspace/new");
  screen.getByRole("button", { name: "Повторить" }).click();
  expect(refetch).toHaveBeenCalledTimes(1);
});
