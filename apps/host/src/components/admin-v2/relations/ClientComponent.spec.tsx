/** @jest-environment jsdom */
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

const mockStoreRead = jest.fn(() => ({
  status: "success",
  data: [
    {
      id: "store-assignment",
      ecommerceModuleStoreId: "shop",
      subjectId: "c8e23fe0-e669-4d84-9a9c-a4582978bcc8",
      variant: "employee",
    },
  ],
}));
const mockDeleteStore = jest.fn().mockResolvedValue({});
jest.mock(
  "@sps/rbac/relations/subjects-to-ecommerce-module-stores/sdk/client",
  () => ({
    api: { delete: () => ({ mutateAsync: mockDeleteStore }) },
  }),
);
jest.mock(
  "@sps/rbac/relations/subjects-to-ecommerce-module-stores/frontend/component",
  () => ({
    Component: (props: {
      subjectId?: string;
      ecommerceModuleStoreId?: string;
      data?: { id: string };
    }) => (
      <div>
        {props.data?.id ? "Edit grant" : "Create grant"} for{" "}
        {props.subjectId ?? props.ecommerceModuleStoreId}
      </div>
    ),
  }),
);
jest.mock("@sps/billing/models/transaction/frontend/component", () => ({
  Component: ({ transactionId }: { transactionId: string }) => (
    <p>Transaction details for {transactionId}</p>
  ),
}));
jest.mock("@sps/billing/models/wallet/frontend/component", () => ({
  Component: ({ walletId }: { walletId: string }) => (
    <p>Wallet details for {walletId}</p>
  ),
}));
jest.mock(
  "@sps/rbac/frontend/component/src/lib/admin-v2/overview/subject/admin-v2-form",
  () => ({
    Component: ({ data }: { data: { id: string } }) => (
      <p>Subject form for {data.id}</p>
    ),
  }),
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
const mockDeleteOrderFile = jest.fn().mockResolvedValue({});
jest.mock(
  "@sps/ecommerce/relations/orders-to-file-storage-module-files/sdk/client",
  () => ({
    api: { delete: () => ({ mutateAsync: mockDeleteOrderFile }) },
  }),
);
jest.mock(
  "@sps/ecommerce/relations/orders-to-file-storage-module-files/frontend/component",
  () => ({
    Component: ({ data }: { data?: { id?: string; orderId?: string } }) => (
      <p>
        {data?.id
          ? "Edit attachment"
          : "Create attachment for " + data?.orderId}
      </p>
    ),
  }),
);

jest.mock(
  "@sps/rbac/relations/subjects-to-identities/frontend/component",
  () => ({ Component: () => null }),
);
const mockDeleteRelation = jest.fn().mockResolvedValue({});
const mockWalletOwners = jest.fn((_props?: unknown) => ({
  status: "success",
  data: [
    {
      id: "wallet-link",
      subjectId: "wallet-owner",
      billingModuleWalletId: "wallet",
      variant: "owner",
    },
  ],
}));
const mockFileOwners = jest.fn((_props?: unknown) => ({
  status: "success",
  data: [
    {
      id: "file-link",
      subjectId: "file-owner",
      fileStorageModuleFileId: "file",
      variant: "owner",
    },
  ],
}));
jest.mock(
  "@sps/rbac/relations/subjects-to-billing-module-wallets/sdk/client",
  () => ({
    api: { find: (props: unknown) => mockWalletOwners(props) },
  }),
);
jest.mock(
  "@sps/rbac/relations/subjects-to-file-storage-module-files/sdk/client",
  () => ({
    api: { find: (props: unknown) => mockFileOwners(props) },
  }),
);
jest.mock(
  "@sps/rbac/relations/subjects-to-file-storage-module-files/frontend/component",
  () =>
    jest.requireActual(
      "@sps/rbac/relations/subjects-to-file-storage-module-files/frontend/component/src/lib/singlepage/find/client",
    ),
);
const mockPeerTransactions = jest.fn(() => ({
  status: "success",
  data: [
    {
      id: "receipt-link",
      sourceTransactionId: "settled",
      targetTransactionId: "reserved",
    },
  ],
}));
interface IWalletFilter {
  column: "walletId" | "transactionId";
  value: string;
}

const mockTransactionWallets = ({
  params,
}: {
  params?: { filters?: { and?: IWalletFilter[] } };
}) => ({
  status: "success",
  data: [
    {
      id: "sender-allocation",
      transactionId: "transaction",
      walletId: "sender",
      variant: "sender",
    },
    {
      id: "wallet-allocation",
      transactionId: "transaction",
      walletId: "provider",
      variant: "provider",
    },
  ].filter((row) =>
    (params?.filters?.and ?? []).every(({ column, value }) => row[column] === value),
  ),
});
const mockAllocationRead = jest.fn(() => ({
  status: "success",
  data: [{ id: "order-line", orderId: "order", productId: "product" }],
}));
const mockLineChargeRead = jest.fn(() => ({ status: "success", data: [] }));
const mockExecutionMessages = jest.fn((_props?: unknown) => ({
  status: "success",
  data: [
    {
      id: "execution-input",
      variant: "input",
      executionId: "execution",
      socialModuleMessageId: "input-message",
    },
  ],
}));
const mockReceiptRead = jest.fn(() => ({
  status: "success",
  data: [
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
    {
      id: "attachment",
      orderId: "order",
      fileStorageModuleFileId: "attachment-file",
      variant: "attachment-default",
    },
    {
      id: "result",
      orderId: "order",
      fileStorageModuleFileId: "result-file",
      variant: "result-original",
    },
    {
      id: "receipt template",
      orderId: "order",
      fileStorageModuleFileId: "template-file",
      variant: "receipt-template",
    },
  ],
}));
jest.mock(
  "@sps/rbac/frontend/component/src/lib/admin-v2/overview/identity/admin-v2-form",
  () => ({ Component: () => null }),
);
jest.mock("@sps/rbac/models/execution/frontend/component", () => ({
  Component: ({ executionId }: { executionId: string }) => (
    <p>Execution details for {executionId}</p>
  ),
}));
jest.mock("@sps/crm/frontend/component/src/lib/admin/workflow/client", () => ({
  WorkflowRelationDetail: () => null,
}));
jest.mock("./bindings", () => {
  const { relationCatalog } = jest.requireActual("./catalog");
  const { modelForm, relationForm, ScopedRelationTable } = jest.requireActual(
    "@sps/shared-frontend-components/singlepage/admin-v2/table/relations",
  );
  const { relationOptions: billing } = jest.requireActual(
    "@sps/billing/frontend/component/src/lib/admin-v2/relations/options",
  );
  const { relationOptions: ecommerce } = jest.requireActual(
    "@sps/ecommerce/frontend/component/src/lib/admin-v2/relations/options",
  );
  const { relationOptions: rbac } = jest.requireActual(
    "@sps/rbac/frontend/component/src/lib/admin-v2/relations/options",
  );
  const { Component: Subject } = jest.requireMock(
    "@sps/rbac/frontend/component/src/lib/admin-v2/overview/subject/admin-v2-form",
  );
  const { Component: OrderFiles } = jest.requireMock(
    "@sps/ecommerce/relations/orders-to-file-storage-module-files/frontend/component",
  );
  const { api: orderFilesApi } = jest.requireMock(
    "@sps/ecommerce/relations/orders-to-file-storage-module-files/sdk/client",
  );
  const { api: storeApi } = jest.requireMock(
    "@sps/rbac/relations/subjects-to-ecommerce-module-stores/sdk/client",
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
    const options =
      module === "ecommerce"
        ? ecommerce[name]
        : module === "rbac"
          ? rbac[name]
          : module === "billing"
            ? billing[name]
            : undefined;
    const isFiles = name === "orders-to-file-storage-module-files";
    const isStore = name === "subjects-to-ecommerce-module-stores";
    const writableRelation = [
      "subjects-to-billing-module-wallets",
      "subjects-to-file-storage-module-files",
      "transactions-to-transactions",
      "transactions-to-wallets",
      "executions-to-social-module-messages",
      "widgets-to-external-widgets",
    ].includes(name);
    const useDelete = isFiles
      ? orderFilesApi.delete
      : isStore
        ? storeApi.delete
        : writableRelation
          ? () => ({ mutateAsync: mockDeleteRelation })
          : undefined;
    owner.relationBindings[name] = {
      ...options,
      ...(isFiles && { renderForm: relationForm(OrderFiles) }),
      ...(writableRelation && {
        renderForm: ({ data }: { data?: { id: string } }) => (
          <p>
            {data?.id ? `Edit association ${data.id}` : "Create association"}
          </p>
        ),
      }),
      Table: function MockRelationTable(props) {
        const useRecords = isStore
          ? mockStoreRead
          : name === "subjects-to-billing-module-wallets"
            ? mockWalletOwners
            : name === "subjects-to-file-storage-module-files"
              ? mockFileOwners
              : name === "executions-to-social-module-messages"
                ? mockExecutionMessages
                : name === "widgets-to-external-widgets"
                  ? () => ({
                      status: "success",
                      data: [
                        {
                          id: "external-link",
                          widgetId: "host-widget",
                          externalModule: "website-builder",
                          externalWidgetId: "widget-id",
                        },
                      ],
                    })
                  : name === "subjects-to-billing-module-transactions"
                    ? () => ({
                        status: "success",
                        data: [
                          {
                            id: "same-link",
                            transactionId: "same-transaction",
                            subjectId: "c8e23fe0-e669-4d84-9a9c-a4582978bcc8",
                            variant: "settlement-provider",
                          },
                        ],
                      })
                    : name === "transactions-to-transactions"
                      ? mockPeerTransactions
                      : name === "transactions-to-wallets"
                        ? mockTransactionWallets
                        : name === "orders-to-products"
                          ? mockAllocationRead
                          : name ===
                              "orders-to-products-to-billing-module-transactions"
                            ? mockLineChargeRead
                            : isFiles
                              ? mockReceiptRead
                              : () => ({ status: "success", data: [] });
        return (
          <ScopedRelationTable
            {...props}
            useRecords={useRecords}
            useDelete={useDelete}
          />
        );
      },
    };
  }
  adminModules.social.modelForms.message = ({ id }: { id: string }) => (
    <p>Message form for {id}</p>
  );
  adminModules.rbac.modelForms.subject = modelForm(Subject);
  adminModules.ecommerce.modelForms.store = () => null;
  return { adminModules };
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
      screen.getAllByRole("tab", { name: new RegExp("^" + name + "$", "i") }),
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
          and: [{ column: "subjectId", method: "eq", value: subject }],
        },
      }),
    }),
  );
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Transactions" }), {
    button: 0,
  });
  expect(await screen.findByText("settlement-provider")).toBeTruthy();
  expect(screen.getAllByText("Variant")).toHaveLength(1);
  expect(screen.getAllByText("same-transaction")).toHaveLength(1);
});
it.each([
  ["rbac", "execution", "execution", "Messages", "executionId"],
  ["social", "message", "input-message", "Executions", "socialModuleMessageId"],
])(
  "edits the execution input association from %s/%s",
  async (module, name, id, tab, column) => {
    render(
      <AdminRelationsProvider>
        <FormRelations module={module} name={name} language="en" id={id}>
          Record
        </FormRelations>
      </AdminRelationsProvider>,
    );
    fireEvent.mouseDown(screen.getByRole("tab", { name: /^Relations/ }), {
      button: 0,
    });
    fireEvent.mouseDown(screen.getByRole("tab", { name: tab }), { button: 0 });
    const row = (await screen.findByText("execution-input")).closest(
      "article",
    )!;
    expect(mockExecutionMessages).toHaveBeenLastCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          filters: { and: [{ column, method: "eq", value: id }] },
        }),
      }),
    );
    expect(screen.getByRole("button", { name: "Add new" })).toBeTruthy();
    expect(within(row).getByRole("button", { name: "Edit" })).toBeTruthy();
    expect(within(row).getByRole("button", { name: "Delete" })).toBeTruthy();
    expect(within(row).getByRole("checkbox")).toBeTruthy();
    for (const [label, details] of [
      ["Execution", "Execution details for execution"],
      ["Message", "Message form for input-message"],
    ]) {
      fireEvent.click(within(row).getByRole("button", { name: label }));
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).getByText(details)).toBeTruthy();
      fireEvent.keyDown(dialog, { key: "Escape" });
    }
  },
);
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

it("opens incoming references to an order line using the selected relation record", async () => {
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
  }).find((view) => view.source.name === "orders-to-products")!;
  fireEvent.mouseDown(screen.getByRole("tab", { name: allocations.title }), {
    button: 0,
  });
  const summary = await screen.findByLabelText("Relations for order-line");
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
    (view) =>
      view.source.name === "orders-to-products-to-billing-module-transactions",
  )!;
  await within(details).findByRole("tab", { name: allocationView.title });
  fireEvent.mouseDown(
    within(details).getByRole("tab", { name: allocationView.title }),
    {
      button: 0,
    },
  );
  await waitFor(() =>
    expect(mockLineChargeRead).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          filters: relationFilters(allocationView, "order-line"),
        }),
      }),
    ),
  );
});

it("preserves ordinary attachment actions and protects files recorded by order workflows", async () => {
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
  const receipt = (await screen.findByText("receipt")).closest("article")!;
  expect(screen.queryByRole("button", { name: "Delete receipt" })).toBeNull();
  for (const id of [
    "receipt",
    "legacy receipt",
    "result",
    "receipt template",
  ]) {
    const row = screen.getByText(id).closest("article")!;
    expect(within(row).queryByRole("button", { name: "Edit" })).toBeNull();
    expect(within(row).queryByRole("button", { name: "Delete" })).toBeNull();
    expect(within(row).queryByRole("checkbox")).toBeNull();
  }

  fireEvent.click(within(receipt).getByRole("button", { name: "File" }));
  await screen.findByText("Protected file for private-file");
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

  const legacyReceipt = screen.getByText("legacy receipt").closest("article")!;
  fireEvent.click(within(legacyReceipt).getByRole("button", { name: "File" }));
  await screen.findByText("Protected file for older-file");
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

  fireEvent.click(screen.getByRole("button", { name: "Add new" }));
  expect(screen.getByText("Create attachment for order")).toBeTruthy();
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

  const attachment = screen.getByText("attachment").closest("article")!;
  fireEvent.click(within(attachment).getByRole("button", { name: "Edit" }));
  expect(screen.getByText("Edit attachment")).toBeTruthy();
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  fireEvent.click(within(attachment).getByRole("button", { name: "Delete" }));
  fireEvent.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "Delete",
    }),
  );
  await waitFor(() =>
    expect(mockDeleteOrderFile).toHaveBeenCalledWith({ id: "attachment" }),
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

it("offers the owning Store Grant actions and protects assistant bindings", async () => {
  const subject = "c8e23fe0-e669-4d84-9a9c-a4582978bcc8";
  mockStoreRead.mockReturnValue({
    status: "success",
    data: [
      {
        id: "ordinary",
        subjectId: subject,
        ecommerceModuleStoreId: "shop",
        variant: "default",
      },
      {
        id: "second-ordinary",
        subjectId: subject,
        ecommerceModuleStoreId: "shop",
        variant: "employee",
      },
      {
        id: "protected",
        subjectId: subject,
        ecommerceModuleStoreId: "shop",
        variant: "assistant",
      },
    ],
  });
  render(
    <AdminRelationsProvider>
      <FormRelations module="rbac" name="subject" id={subject} language="en">
        Edit subject
      </FormRelations>
    </AdminRelationsProvider>,
  );
  fireEvent.mouseDown(screen.getByRole("tab", { name: /^Relations/ }), {
    button: 0,
  });
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Stores" }), {
    button: 0,
  });

  const ordinary = (await screen.findByText("ordinary")).closest("article")!;
  const assistant = screen.getByText("protected").closest("article")!;
  expect(within(assistant).queryByRole("button", { name: "Edit" })).toBeNull();
  expect(
    within(assistant).queryByRole("button", { name: "Delete" }),
  ).toBeNull();
  expect(within(assistant).queryByRole("checkbox")).toBeNull();
  expect(within(assistant).getByRole("button", { name: "Store" })).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Add new" }));
  const add = screen.getByRole("dialog");
  expect(within(add).getByText("Create grant for " + subject)).toBeTruthy();
  fireEvent.keyDown(add, { key: "Escape" });

  fireEvent.click(within(ordinary).getByRole("button", { name: "Edit" }));
  const edit = screen.getByRole("dialog");
  expect(within(edit).getByText("Edit grant for " + subject)).toBeTruthy();
  fireEvent.keyDown(edit, { key: "Escape" });

  fireEvent.click(within(ordinary).getByRole("button", { name: "Delete" }));
  fireEvent.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "Delete",
    }),
  );
  await waitFor(() =>
    expect(mockDeleteStore).toHaveBeenCalledWith({ id: "ordinary" }),
  );

  mockDeleteStore.mockClear();
  fireEvent.click(
    within(ordinary).getByRole("checkbox", { name: "Select row ordinary" }),
  );
  expect(screen.getByText("1 selected")).toBeTruthy();
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Select visible rows" }),
  );
  expect(screen.getByText("2 selected")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Delete selected" }));
  fireEvent.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "Delete selected",
    }),
  );
  await waitFor(() => {
    expect(mockDeleteStore.mock.calls).toEqual([
      [{ id: "ordinary" }],
      [{ id: "second-ordinary" }],
    ]);
  });

  const search = screen.getByPlaceholderText("Search entities...");
  fireEvent.keyDown(screen.getAllByRole("combobox")[0], { key: "ArrowDown" });
  fireEvent.click(
    screen.getByRole("option", { name: "Field: Ecommerce Module Store Id" }),
  );
  fireEvent.change(search, { target: { value: "shop" } });
  await waitFor(() =>
    expect(mockStoreRead).toHaveBeenLastCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          filters: {
            and: [
              { column: "subjectId", method: "eq", value: subject },
              {
                column: "ecommerceModuleStoreId",
                method: "ilike",
                value: "shop",
              },
            ],
          },
        }),
      }),
    ),
  );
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
  expect(
    screen.getByRole("button", { name: "Source Transaction" }),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Add new" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Delete" })).toBeTruthy();
  expect(screen.getAllByRole("checkbox").length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole("button", { name: "Target Transaction" }));
  expect(
    await screen.findByText("Transaction details for reserved"),
  ).toBeTruthy();
});

it.each([
  {
    module: "billing",
    name: "wallet",
    owner: "wallet-owner",
    endpoint: "Wallet",
    column: "billingModuleWalletId",
    useRecords: mockWalletOwners,
  },
  {
    module: "file-storage",
    name: "file",
    owner: "file-owner",
    endpoint: "File",
    column: "fileStorageModuleFileId",
    useRecords: mockFileOwners,
  },
])(
  "opens both records from a reverse $endpoint ownership row",
  async ({ module, name, owner, endpoint, column, useRecords }) => {
    render(
      <AdminRelationsProvider>
        <FormRelations module={module} name={name} id={name} language="en">
          Edit record
        </FormRelations>
      </AdminRelationsProvider>,
    );
    fireEvent.mouseDown(screen.getByRole("tab", { name: /^Relations/ }), {
      button: 0,
    });
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Subjects" }), {
      button: 0,
    });

    const row = (await screen.findByText(owner, {}, { timeout: 5000 })).closest(
      "article",
    )!;
    expect(useRecords).toHaveBeenLastCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({
          filters: { and: [{ column, method: "eq", value: name }] },
        }),
      }),
    );
    fireEvent.click(within(row).getByRole("button", { name: "Subject" }));
    await screen.findByText("Subject form for " + owner);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    fireEvent.click(within(row).getByRole("button", { name: endpoint }));
    await screen.findByText(endpoint + " details for " + name);
  },
);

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

it("distinguishes identically named models from different modules", async () => {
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
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Widgets · host" }), {
    button: 0,
  });
  const placement = (await screen.findByText("external-link")).closest(
    "article",
  )!;
  expect(within(placement).getByText("host-widget")).toBeTruthy();
  expect(within(placement).getByText("widget-id")).toBeTruthy();
});

it("opens the wallet belonging to the provider role on a transaction", async () => {
  render(
    <AdminRelationsProvider>
      <FormRelations module="billing" name="wallet" id="provider" language="en">
        Wallet details
      </FormRelations>
    </AdminRelationsProvider>,
  );
  fireEvent.mouseDown(screen.getByRole("tab", { name: /^Relations/ }), {
    button: 0,
  });
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Transactions" }), {
    button: 0,
  });

  expect(await screen.findByText("wallet-allocation")).toBeTruthy();
  expect(screen.queryByText("sender-allocation")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Wallet" }));
  expect(await screen.findByText("Wallet details for provider")).toBeTruthy();
  expect(screen.queryByText("Wallet details for sender")).toBeNull();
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
