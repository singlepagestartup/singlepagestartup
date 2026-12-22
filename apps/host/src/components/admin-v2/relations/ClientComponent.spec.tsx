/**
 * @jest-environment jsdom
 *
 * BDD Suite: relation catalogue and project composition (#240, #145).
 * Given: registered endpoints, project-provided panels and rendered placements.
 * When: a panel opens, a referenced association expands or its endpoints change.
 * Then: the catalogue preserves each role and scope, configured panels follow their
 * policy, unopened readers remain dormant and obsolete placements are rejected.
 */
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { FormRelations } from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";
import type { ComponentType } from "react";
import type { IAdminRelationEndpointProps } from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";
import type { IAdminRelationBinding } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";
import { AdminRelationsProvider } from "./ClientComponent";
import {
  matchesPlacement,
  relationFilters,
  relationFormDefaults,
  relationViews,
} from "./views";
import { relationCatalog } from "./catalog";
import { reverseRelationPanels } from "./forms";

// The browser scenarios cover the actual SDK, records and endpoint forms.
// This consumer isolates catalogue composition, lazy reads and panel overrides.
const subjectId = "c8e23fe0-e669-4d84-9a9c-a4582978bcc8";
const mockStoreRead = jest.fn(() => ({
  status: "success",
  data: [
    {
      id: "store-assignment",
      ecommerceModuleStoreId: "shop",
      subjectId,
      variant: "crm-worker",
    },
  ],
}));
const mockAllocationRead = jest.fn(() => ({
  status: "success",
  data: [{ id: "order-line", orderId: "order", productId: "product" }],
}));
const mockLineChargeRead = jest.fn(() => ({
  status: "success",
  data: [
    {
      id: "line-charge",
      ordersToProductsId: "order-line",
      billingModuleTransactionId: "charge-transaction",
      variant: "default",
    },
  ],
}));
const mockReceipts = [
  {
    id: "receipt",
    orderId: "order",
    fileStorageModuleFileId: "private-file",
    variant: "receipt-private",
  },
  {
    id: "legacy receipt",
    orderId: "order",
    fileStorageModuleFileId: "older-file",
    variant: "receipt-default",
  },
];

jest.mock("@sps/billing/models/transaction/frontend/component", () => ({
  Component: () => null,
}));
jest.mock("@sps/billing/models/wallet/frontend/component", () => ({
  Component: () => null,
}));
jest.mock("@sps/rbac/models/execution/frontend/component", () => ({
  Component: () => null,
}));
jest.mock(
  "@sps/rbac/frontend/component/src/lib/admin-v2/overview/identity/admin-v2-form",
  () => ({ Component: () => null }),
);
jest.mock(
  "@sps/rbac/relations/subjects-to-identities/frontend/component",
  () => ({ Component: () => null }),
);
jest.mock(
  "@sps/rbac/frontend/component/src/lib/admin-v2/overview/subject/admin-v2-form/LinkedFile",
  () => ({
    LinkedFile: ({ id, readOnly }: { id: string; readOnly?: boolean }) => (
      <p>
        {readOnly ? "Protected file" : "File details"} for {id}
      </p>
    ),
  }),
);
jest.mock("@sps/crm/frontend/component/src/lib/admin/workflow/client", () => ({
  WorkflowRelationDetail: () => null,
}));

jest.mock("./bindings", () => {
  const { relationCatalog } = jest.requireActual("./catalog");
  const { ScopedRelationTable } = jest.requireActual(
    "@sps/shared-frontend-components/singlepage/admin-v2/table/relations",
  );
  const { relationOptions: ecommerce } = jest.requireActual(
    "@sps/ecommerce/frontend/component/src/lib/admin-v2/relations/options",
  );
  interface IMockModule {
    modelForms: Record<string, ComponentType<IAdminRelationEndpointProps>>;
    relationBindings: Record<string, IAdminRelationBinding>;
  }
  const adminModules: Record<string, IMockModule> = {};
  for (const { module, name } of relationCatalog) {
    const owner = (adminModules[module] ??= {
      modelForms: {},
      relationBindings: {},
    });
    const isFiles = name === "orders-to-file-storage-module-files";
    owner.relationBindings[name] = {
      ...(module === "ecommerce" ? ecommerce[name] : undefined),
      ...(isFiles && { renderForm: () => <p>Order file editor</p> }),
      Table: function MockRelationTable(props) {
        const useRecords =
          name === "subjects-to-ecommerce-module-stores"
            ? mockStoreRead
            : name === "orders-to-products"
              ? mockAllocationRead
              : name === "orders-to-products-to-billing-module-transactions"
                ? mockLineChargeRead
                : isFiles
                  ? () => ({ status: "success", data: mockReceipts })
                  : () => ({ status: "success", data: [] });
        return <ScopedRelationTable {...props} useRecords={useRecords} />;
      },
    };
  }
  return { adminModules };
});

it("retains the configured panel and defers the Store read until selected", async () => {
  mockStoreRead.mockClear();
  render(
    <AdminRelationsProvider>
      <FormRelations
        module="rbac"
        name="subject"
        language="en"
        id={subjectId}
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
  expect(
    screen.queryByRole("tab", {
      name: /provider associations|customer|owner|actor|settlement/i,
    }),
  ).toBeNull();
  expect(mockStoreRead).not.toHaveBeenCalled();
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Stores" }), {
    button: 0,
  });
  expect(await screen.findByText("crm-worker")).toBeTruthy();
  expect(mockStoreRead).toHaveBeenCalled();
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
  expect(relationFormDefaults(external, "widget")).toEqual({
    externalWidgetId: "widget",
    externalModule: "social",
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

it("loads the referenced association only after expanding its fallback disclosure", async () => {
  mockLineChargeRead.mockClear();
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
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Products" }), {
    button: 0,
  });
  const summary = await screen.findByLabelText("Relations for order-line");
  const details = summary.closest("details")!;
  expect(details.open).toBe(false);
  expect(mockLineChargeRead).not.toHaveBeenCalled();
  fireEvent.click(summary);
  await waitFor(() => expect(details.open).toBe(true));
  const transactions = await within(details).findByRole("tab", {
    name: "Transactions",
  });
  fireEvent.mouseDown(transactions, { button: 0 });
  expect(await within(details).findByText("line-charge")).toBeTruthy();
  expect(mockLineChargeRead).toHaveBeenCalledWith(
    expect.objectContaining({
      params: expect.objectContaining({
        filters: {
          and: [
            { column: "ordersToProductsId", method: "eq", value: "order-line" },
          ],
        },
      }),
    }),
  );
});

it("replaces a configured receipt editor and preserves the exact protected File reference", async () => {
  render(
    <AdminRelationsProvider>
      <FormRelations
        module="ecommerce"
        name="order"
        id="order"
        language="en"
        sections={[
          {
            id: "orders-to-file-storage-module-files",
            title: "Files",
            content: <button>Delete receipt</button>,
          },
        ]}
      >
        Edit order
      </FormRelations>
    </AdminRelationsProvider>,
  );
  fireEvent.mouseDown(screen.getByRole("tab", { name: /^Relations/ }), {
    button: 0,
  });
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Files" }), {
    button: 0,
  });
  expect(screen.queryByRole("button", { name: "Delete receipt" })).toBeNull();
  for (const { id, fileStorageModuleFileId } of mockReceipts) {
    const row = (await screen.findByText(id)).closest("article")!;
    fireEvent.click(within(row).getByRole("button", { name: "File" }));
    await screen.findByText(`Protected file for ${fileStorageModuleFileId}`);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  }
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
    "Stores",
    "Subjects to ecommerce module stores",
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
  expect(relationFormDefaults(reverse!, "shop")).toEqual({
    ecommerceModuleStoreId: "shop",
  });
});

it("keeps an explicit downstream reverse-panel override effective", async () => {
  const key = "billing/wallet:rbac/subjects-to-billing-module-wallets";
  reverseRelationPanels.set(key, ({ id }) => (
    <p>Custom owner editor for {id}</p>
  ));
  try {
    render(
      <AdminRelationsProvider>
        <FormRelations module="billing" name="wallet" id="wallet" language="en">
          Record
        </FormRelations>
      </AdminRelationsProvider>,
    );
    fireEvent.mouseDown(screen.getByRole("tab", { name: /^Relations/ }), {
      button: 0,
    });
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Subjects" }), {
      button: 0,
    });
    expect(
      await screen.findByText("Custom owner editor for wallet"),
    ).toBeTruthy();
  } finally {
    reverseRelationPanels.delete(key);
  }
});

it("does not offer an old external placement after its endpoint or module changed", () => {
  const external = relationCatalog.find(
    (source) => source.name === "widgets-to-external-widgets",
  )!;
  const row = {
    id: "placement",
    widgetId: "host",
    externalWidgetId: "hero",
    externalModule: "website-builder",
  };
  const { getByRole } = render(
    <div data-module="host" data-model="widget" data-id="host">
      <section
        aria-label="Placement"
        data-module="host"
        data-relation={external.name}
        data-id="placement"
      >
        <div data-module="website-builder" data-model="widget" data-id="hero" />
      </section>
    </div>,
  );
  const wrapper = getByRole("region");
  expect(matchesPlacement(external, wrapper, row)).toBe(true);
  for (const changed of [
    { externalModule: "crm" },
    { externalWidgetId: "other" },
    { widgetId: "new-host" },
  ]) {
    const moved = { ...row, ...changed };
    expect(matchesPlacement(external, wrapper, moved)).toBe(false);
  }
});
it("resolves the page through the surrounding layout", () => {
  const source = relationCatalog.find(
    (entry) => entry.module === "host" && entry.name === "pages-to-widgets",
  )!;
  const { getByRole } = render(
    <div data-module="host" data-model="page" data-id="page">
      <div data-module="host" data-model="layout" data-id="layout">
        <section
          aria-label="Placement"
          data-module="host"
          data-relation={source.name}
        >
          <div data-module="host" data-model="widget" data-id="host" />
        </section>
      </div>
    </div>,
  );
  const row = { id: "link", pageId: "page", widgetId: "host" };
  expect(matchesPlacement(source, getByRole("region"), row)).toBe(true);
});

it("identifies a Blog placement from either endpoint or its standalone relation row", () => {
  const source = relationCatalog.find(
    (entry) => entry.module === "blog" && entry.name === "widgets-to-articles",
  )!;
  const row = { id: "link", articleId: "article", widgetId: "grid" };
  const { getByRole } = render(
    <article data-module="blog" data-model="article" data-id="article">
      <section
        aria-label="Placement"
        data-module="blog"
        data-relation={source.name}
        data-id="link"
      >
        <div data-module="blog" data-model="widget" data-id="grid" />
      </section>
    </article>,
  );
  const wrapper = getByRole("region");
  expect(matchesPlacement(source, wrapper, row)).toBe(true);
  expect(
    matchesPlacement(source, wrapper, {
      ...row,
      articleId: "other",
    } as typeof row),
  ).toBe(false);
  wrapper.replaceChildren();
  wrapper.remove();
  expect(matchesPlacement(source, wrapper, row)).toBe(true);
  expect(matchesPlacement(source, wrapper, { ...row, id: "other" })).toBe(
    false,
  );
});
