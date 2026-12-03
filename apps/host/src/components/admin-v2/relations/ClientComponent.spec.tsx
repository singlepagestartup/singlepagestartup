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
const mockPeerTransactions = jest.fn(() => ({
  status: "success",
  data: [
    {
      id: "receipt-link",
      settlementTransactionId: "settled",
      reservationTransactionId: "reserved",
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
            : source.name === "subjects-to-billing-module-transactions"
              ? () => ({
                  status: "success",
                  data: [
                    {
                      id: "same-link",
                      transactionId: "same-transaction",
                      actorId: "c8e23fe0-e669-4d84-9a9c-a4582978bcc8",
                      settlementProviderSubjectId:
                        "c8e23fe0-e669-4d84-9a9c-a4582978bcc8",
                    },
                  ],
                })
              : source.name === "transactions-to-transactions"
                ? mockPeerTransactions
                : source.name === "orders-to-billing-module-transactions"
                  ? mockAllocationRead
                  : () => ({ status: "success", data: [] }),
      ]),
    ),
  };
});

it("shows one tab for each related model, and loads all roles only when selected", async () => {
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
            id: "subjects-to-identities",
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
  for (const name of ["Identities", "Stores", "Transactions"]) {
    expect(
      screen.getAllByRole("tab", { name: new RegExp(name, "i") }),
    ).toHaveLength(1);
    expect(screen.getByRole("tab", { name })).toBeTruthy();
  }
  expect(
    screen.queryByRole("tab", {
      name: /provider associations|customer|owner|actor|settlement/i,
    }),
  ).toBeNull();
  expect(mockStoreRead).not.toHaveBeenCalled();
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Stores" }), {
    button: 0,
  });
  expect(await screen.findByText("employee")).toBeTruthy();
  expect(screen.getByText("Variant")).toBeTruthy();
  expect(mockStoreRead).toHaveBeenLastCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({
        filters: {
          or: [
            { column: "subjectId", method: "eq", value: subject },
            { column: "customerSubjectId", method: "eq", value: subject },
          ],
        },
      }),
    }),
  );
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Transactions" }), {
    button: 0,
  });
  expect(await screen.findByText("Actor, Settlement Provider")).toBeTruthy();
  expect(screen.getAllByText("Variant")).toHaveLength(1);
  expect(screen.getAllByText("same-transaction")).toHaveLength(1);
});
it("qualifies external Widget IDs by their module and distinguishes wallet policy from balances", () => {
  const [external] = relationViews(relationCatalog, {
    module: "social",
    name: "widget",
  }).filter((view) =>
    view.fields.some((field) => field.column === "externalWidgetId"),
  );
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
  const policy = currencyViews.find((view) =>
    view.fields.some((field) => field.column === "allowedCurrencyIds"),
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

it("uses the registered peer name and keeps all endpoint roles in each relation", () => {
  for (const source of relationCatalog) {
    for (const endpoint of source.fields) {
      const incoming = relationViews([source], endpoint).filter(
        (view) => !view.outgoing,
      );
      expect(incoming).toHaveLength(1);
      expect(incoming[0].fields).toEqual(
        source.fields.filter(
          (field) =>
            field.module === endpoint.module && field.name === endpoint.name,
        ),
      );
    }
  }
  const subjectViews = relationViews(relationCatalog, {
    module: "rbac",
    name: "subject",
  });
  expect(subjectViews.map((view) => view.title).sort()).toEqual([
    "Actions",
    "Articles",
    "Chats",
    "Executions",
    "Files",
    "Identities",
    "Orders",
    "Payment intents",
    "Products",
    "Profiles",
    "Roles",
    "Stages",
    "Stores",
    "Tasks",
    "Topics",
    "Transactions",
    "Wallets",
  ]);
  const reverse = relationViews(relationCatalog, {
    module: "ecommerce",
    name: "store",
  }).find((view) => view.source.name === "subjects-to-ecommerce-module-stores");
  expect(reverse?.title).toBe("Subjects");
});

it("keeps the other transaction reachable from a self-relation", async () => {
  render(
    <AdminRelationsProvider>
      <FormRelations
        module="billing"
        name="transaction"
        id="settled"
        language="en"
      >
        Details
      </FormRelations>
    </AdminRelationsProvider>,
  );
  fireEvent.mouseDown(screen.getByRole("tab", { name: /^Relations/ }), {
    button: 0,
  });
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Transactions" }), {
    button: 0,
  });
  const peer = await screen.findByRole("link", { name: "reserved" });
  expect(peer.getAttribute("href")).toMatch(/billing\/transaction\/reserved$/);
  expect(screen.getByText("Settlement Transaction")).toBeTruthy();
});

it("distinguishes identically named models from different modules", () => {
  render(
    <AdminRelationsProvider>
      <FormRelations
        module="website-builder"
        name="widget"
        id="widget-id"
        language="en"
      >
        Widget
      </FormRelations>
    </AdminRelationsProvider>,
  );
  fireEvent.mouseDown(screen.getByRole("tab", { name: /^Relations/ }), {
    button: 0,
  });
  for (const module of ["host", "blog", "crm", "rbac", "social"]) {
    expect(
      screen.getByRole("tab", { name: "Widgets · " + module }),
    ).toBeTruthy();
  }
  expect(
    relationViews(relationCatalog, { module: "host", name: "widget" }).find(
      (view) => view.source.name === "widgets-to-external-widgets",
    )?.title,
  ).toBe("External widgets");
});
