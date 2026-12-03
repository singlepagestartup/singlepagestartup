/** @jest-environment jsdom */
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { FormRelations } from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";
import { AdminRelationsProvider } from "./ClientComponent";
import { relationFilters, relationViews } from "./views";
import { relationCatalog } from "./catalog";

const mockStoreRead = jest.fn(() => ({
  status: "success",
  data: [
    {
      id: "store-assignment",
      ecommerceModuleStoreId: "shop",
      variant: "employee",
    },
  ],
}));
const mockAllocationRead = jest.fn(() => ({
  status: "success",
  data: [{ id: "allocation", transactionId: "transaction" }],
}));
jest.mock("./readers", () => {
  const { relationCatalog } = jest.requireActual("./catalog");
  return {
    relationReaders: Object.fromEntries(
      relationCatalog.map((source: { module: string; name: string }) => [
        source.module + "/" + source.name,
        async () =>
          source.name === "subjects-to-ecommerce-module-stores"
            ? mockStoreRead
            : source.name === "orders-to-billing-module-transactions"
              ? mockAllocationRead
              : () => ({ status: "success", data: [] }),
      ]),
    ),
  };
});

it("opens each role on the selected Subject and loads the relation only when its tab opens", async () => {
  const subject = "c8e23fe0-e669-4d84-9a9c-a4582978bcc8";
  render(
    <AdminRelationsProvider>
      <FormRelations
        module="rbac"
        name="subject"
        language="en"
        id={subject}
        sections={[
          {
            id: "rbac/subjects-to-identities/subjectId",
            title: "Identities",
            content: "Edit identities",
          },
        ]}
      >
        Edit subject
      </FormRelations>
    </AdminRelationsProvider>,
  );
  expect(mockStoreRead).not.toHaveBeenCalled();
  fireEvent.mouseDown(screen.getByRole("tab", { name: /^Relations/ }), {
    button: 0,
  });
  expect(screen.getByText("Edit identities")).toBeTruthy();
  expect(screen.getByRole("tab", { name: "Identities (Owner)" })).toBeTruthy();
  expect(screen.getAllByRole("tab", { name: /^Identities$/ })).toHaveLength(1);
  expect(mockStoreRead).not.toHaveBeenCalled();
  fireEvent.mouseDown(screen.getByRole("tab", { name: /^Stores$/ }), {
    button: 0,
  });
  await waitFor(() =>
    expect(mockStoreRead).toHaveBeenLastCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          filters: {
            and: [{ column: "subjectId", method: "eq", value: subject }],
          },
        }),
      }),
    ),
  );
  expect(await screen.findByText("employee")).toBeTruthy();
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Stores (Customer)" }), {
    button: 0,
  });
  await waitFor(() =>
    expect(mockStoreRead).toHaveBeenLastCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          filters: {
            and: [
              { column: "customerSubjectId", method: "eq", value: subject },
            ],
          },
        }),
      }),
    ),
  );
});

it("qualifies external Widget IDs by their module and distinguishes wallet policy from balances", () => {
  const [external] = relationViews(relationCatalog, {
    module: "social",
    name: "widget",
  }).filter((view) => view.field.column === "externalWidgetId");
  expect(relationFilters(external, "widget")).toEqual({
    and: [
      { column: "externalWidgetId", method: "eq", value: "widget" },
      { column: "externalModule", method: "eq", value: "social" },
    ],
  });
  const currencyViews = relationViews(relationCatalog, {
    module: "billing",
    name: "currency",
  });
  const policy = currencyViews.find(
    (view) => view.field.column === "allowedCurrencyIds",
  )!;
  const balance = currencyViews.find(
    (view) => view.source.name === "wallets-to-currencies",
  )!;
  expect(relationFilters(policy, "currency").and).toEqual([
    {
      column: "allowedCurrencyIds",
      method: "arrayContains",
      value: ["currency"],
    },
  ]);
  expect(relationFilters(balance, "currency").and).toEqual([
    { column: "currencyId", method: "eq", value: "currency" },
  ]);
});

it("opens incoming references to an allocation using the selected relation record", async () => {
  render(
    <AdminRelationsProvider>
      <FormRelations module="ecommerce" name="order" language="en" id="order">
        Edit order
      </FormRelations>
    </AdminRelationsProvider>,
  );
  fireEvent.mouseDown(screen.getByRole("tab", { name: /^Relations/ }), {
    button: 0,
  });
  const allocations = relationViews(relationCatalog, {
    module: "ecommerce",
    name: "order",
  }).find(
    (view) => view.source.name === "orders-to-billing-module-transactions",
  )!;
  fireEvent.mouseDown(screen.getByRole("tab", { name: allocations.title }), {
    button: 0,
  });
  const summary = await screen.findByLabelText("Relations for allocation");
  const details = summary.closest("details")!;
  expect(details.open).toBe(false);
  fireEvent.click(summary);
  await waitFor(() => expect(details.open).toBe(true));
  const references = relationViews(relationCatalog, {
    module: allocations.source.module,
    name: allocations.source.name,
  });
  expect(references.length).toBeGreaterThan(0);
  const allocationView = references.find(
    (view) => view.source.name === allocations.source.name,
  )!;
  await within(details).findByRole("tab", { name: allocationView.title });
  fireEvent.mouseDown(
    within(details).getByRole("tab", { name: allocationView.title }),
    {
      button: 0,
    },
  );
  await waitFor(() =>
    expect(mockAllocationRead).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          filters: relationFilters(allocationView, "allocation"),
        }),
      }),
    ),
  );
});
