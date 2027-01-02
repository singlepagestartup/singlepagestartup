/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type { IStoreProduct } from "@sps/rbac/models/subject/sdk/model";
import type { IModel as IWidget } from "@sps/rbac/models/widget/sdk/model";
import type { ReactNode } from "react";
import { Component as Overview } from "../../../../subject-me-ecommerce-module-store-overview-default";
import { variant as overviewVariant } from "../../../../subject-me-ecommerce-module-store-overview-default/interface";
import { Component as EmployeeCreate } from "./employees/create";
import { variant as employeeCreateVariant } from "./employees/create/interface";
import { Component as EmployeeDetail } from "./employees/detail";
import { variant as employeeDetailVariant } from "./employees/detail/interface";
import { Component as ProductDetail } from "./products/detail";
import { variant as productDetailVariant } from "./products/detail/interface";
import { Component as ProductEdit } from "./products/edit";
import { variant as productEditVariant } from "./products/edit/interface";
import { Component as Employees } from "./employees";
import { variant as employeesVariant } from "./employees/interface";
import { Component as OrderDetail } from "./orders/detail";
import { variant as orderDetailVariant } from "./orders/detail/interface";
import { Component as Products } from "./products";
import { variant as productsVariant } from "./products/interface";
import { Component as Settings } from "./settings";
import { variant as settingsVariant } from "./settings/interface";

import { Component as StoreWallets } from "./wallets";
import { variant as storeWalletsVariant } from "./wallets/interface";

const mockStoreWallets = jest.fn();
const mockWalletById = jest.fn();
const mockStoreAssignments = jest.fn();
const mockWalletAccounts = jest.fn();
const mockWalletWrite = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockRefresh = jest.fn();
const mockFindOffers = jest.fn();
const mockFindStore = jest.fn();
const mockPresentationFind = jest.fn();
const mockEmployeeConversation = jest.fn();
let mockAuthenticated: boolean;
let mockStoreDescription: Record<string, string> | null;
let mockStoreUpdatedAt: string | Date | undefined;
let mockStoreEnglishTitle: string;

jest.mock("server-only", () => ({}));
jest.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: mockReplace,
    push: mockPush,
    refresh: mockRefresh,
  }),
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
jest.mock("../../crm-module/task/detail/ClientComponent", () => ({
  TaskForStore: ({ taskId, orderId }: { taskId: string; orderId: string }) => (
    <p>{`Чат ${taskId} · заказ ${orderId}`}</p>
  ),
}));
jest.mock("@sps/rbac/models/widget/sdk/client", () => ({
  api: {},
  Provider: jest.fn(),
}));
jest.mock("@sps/rbac/models/widget/sdk/server", () => ({ api: {} }));
jest.mock(
  "@sps/rbac/relations/widgets-to-website-builder-module-widgets/frontend/component",
  () => ({
    Component: (props: {
      children: ReactNode | ((result: object) => ReactNode);
      apiProps: object;
    }) => {
      if (typeof props.children === "function") {
        mockPresentationFind(props.apiProps);
        return props.children({ data: [{ id: "presentation-link" }] });
      }
      return props.children;
    },
  }),
);
jest.mock(
  "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/frontend/component",
  () => ({
    Component: (props: {
      variant: string;
      apiProps?: object;
      children: (result: object) => ReactNode;
    }) => {
      if (props.variant === "find") {
        expect(props.apiProps).toMatchObject({
          params: {
            filters: {
              and: [
                { column: "widgetId", method: "eq", value: "store-widget" },
              ],
            },
          },
        });
        return props.children({
          data: [
            { id: "header-link", ecommerceModuleWidgetId: "header-widget" },
          ],
        });
      }
      const { Component } = jest.requireActual(
        "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/frontend/component/src/lib/singlepage/default/Component",
      );
      return <Component {...props} />;
    },
  }),
);
jest.mock("@sps/ecommerce/models/widget/frontend/component", () => ({
  Component: (props: {
    variant: string;
    apiProps?: object;
    children: (result: object) => ReactNode;
  }) => {
    if (props.variant === "find-by-id") {
      return props.children({
        data: { id: "header-widget", variant: "store-header-default" },
      });
    }
    const { Component } = jest.requireActual(
      "@sps/ecommerce/models/widget/frontend/component/src/lib/singlepage/store/header-default/Component",
    );
    return <Component {...props} />;
  },
}));
jest.mock("@sps/ecommerce/models/store/frontend/component", () => ({
  Component: (props: {
    id?: string;
    variant: string;
    children: (result: object) => ReactNode;
    apiProps: {
      params: { filters: { and: { column: string; value: string }[] } };
    };
  }) => {
    if (props.variant === "header-default") {
      const { Component } = jest.requireActual(
        "@sps/ecommerce/models/store/frontend/component/src/lib/singlepage/header-default/Component",
      );
      return <Component {...props} />;
    }
    if (props.variant === "find-by-id")
      return props.children({
        data: {
          id: props.id,
          slug: "shop",
          title: { ru: "Лавка", en: "Shop" },
        },
      });
    mockFindStore(props.apiProps);
    if (
      props.apiProps.params.filters.and.some(
        ({ column, value }) => column === "slug" && value === "atelier",
      )
    ) {
      return props.children({
        data: [{ id: "store-2", slug: "atelier", title: { ru: "Ателье" } }],
      });
    }
    return props.children({
      data: [
        {
          id: "store-1",
          slug: "shop",
          adminTitle: "Shop admin",
          variant: "default",
          title: { ru: "Лавка", en: mockStoreEnglishTitle, fr: "Boutique" },
          updatedAt: mockStoreUpdatedAt,
          shortDescription: { en: "Studio shop" },
          description: mockStoreDescription,
        },
      ],
    });
  },
}));
jest.mock(
  "@sps/ecommerce/relations/stores-to-products/frontend/component",
  () => ({
    Component: (props: {
      children: (result: object) => ReactNode;
      apiProps: object;
    }) => {
      mockFindOffers(props.apiProps);
      return props.children({
        data: [{ id: "offer-public", productId: "product-1" }],
      });
    },
  }),
);
jest.mock("@sps/ecommerce/models/product/frontend/component", () => ({
  Component: (props: { children: (result: object) => ReactNode }) =>
    props.children({ data: { id: "product-1", adminTitle: "Обложка" } }),
}));
jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  SubjectProviderKey: jest.requireActual(
    "@sps/rbac/models/subject/frontend/component/src/lib/singlepage/identity/provider-key/SubjectProviderKey",
  ).SubjectProviderKey,
  Component: (props: {
    variant: string;
    children: (result: object) => ReactNode;
    fallback: ReactNode;
  }) => {
    if (props.variant.endsWith("-count")) {
      const { Component } = jest.requireActual(
        "@sps/rbac/models/subject/frontend/component",
      );
      return <Component {...props} />;
    }
    if (props.variant === "social-module-profile-chat-overview-default") {
      mockEmployeeConversation(props);
      return <p>История служебного чата</p>;
    }
    if (props.variant === "me-ecommerce-module-product-card-default") {
      return "Каталог товара";
    }
    return props.children({
      data: { id: mockAuthenticated ? "owner" : "visitor" },
      authenticated: mockAuthenticated,
    });
  },
}));
jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  Provider: ({ children }: { children: ReactNode }) => children,
  api: {
    ecommerceModuleOrderFindByIdPaymentFind: () => ({ data: [] }),
    ecommerceModuleStoreFindByIdOrderFindByIdPaymentFind: () => ({ data: [] }),
    ecommerceModuleStoreFindByIdBillingModuleWalletFind: (input: unknown) =>
      mockStoreWallets(input),
    billingModuleWalletFindById: () => ({}),
    ecommerceModuleStoreFindByIdBillingModuleWalletFindById: (input: unknown) =>
      mockWalletById(input),
    ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTitleUpdate: (
      input: unknown,
    ) => mockWalletWrite(input),
    billingModuleWalletFindByIdHistory: () => ({}),
    ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdHistory: () => ({
      data: { items: [] },
    }),
    ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFind: (
      input: unknown,
    ) => mockStoreAssignments(input),
    ecommerceModuleStoreFindByIdBillingModuleWalletOptions: (input: unknown) =>
      mockWalletAccounts(input),
    ecommerceModuleStoreFindByIdBillingModuleWalletFindByIdTransferOfferFind:
      () => ({ data: mockWalletAccounts()?.data?.offers }),
    billingModuleWalletFind: (input: unknown) => mockWalletAccounts(input),
    ecommerceModuleStoreFindByIdBillingModuleRevenueAccountCreate: (
      input: unknown,
    ) => mockWalletWrite(input),
    ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentFindByIdEnd: (
      input: unknown,
    ) => mockWalletWrite(input),
    ecommerceModuleStoreFindByIdBillingModuleWalletAssignmentCreate: (
      input: unknown,
    ) => mockWalletWrite(input),
    ecommerceModuleStoreFindById: jest.fn(),
    ecommerceModuleCatalogContext: () => ({
      data: { products: [], offers: [] },
    }),
    ecommerceModuleStoreFindByIdProductCount: jest.fn(),
    ecommerceModuleStoreFindByIdOrderCount: jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleTaskCount: jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleTaskOptions: jest.fn(),
    ecommerceModuleStoreFindByIdEmployeeFind: jest.fn(),
    ecommerceModuleStoreFindByIdEmployeeFindById: jest.fn(),
    ecommerceModuleStoreFindByIdOrderFindById: jest.fn(),
    ecommerceModuleStoreFindByIdCrmModuleTaskFind: jest.fn(),
    ecommerceModuleStoreFindByIdEmployeeCreate: jest.fn(),
    ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate: jest.fn(),
    ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen: jest.fn(),
    ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate:
      jest.fn(),
    providerConnections: jest.fn(),
    useSubjectProviderConnection: jest.fn(() => ({
      data: { connections: [] },
    })),
    connectStoreProvider: jest.fn(),
    rotateStoreProvider: jest.fn(),
    revokeStoreProvider: jest.fn(),
    ecommerceModuleStoreFindByIdProductCreate: jest.fn(),
    ecommerceModuleStoreFindByIdUpdate: jest.fn(),
    ecommerceModuleStoreFindByIdProductFind: jest.fn(),
    ecommerceModuleStoreFindByIdProductFindById: jest.fn(),
    ecommerceModuleStoreFindByIdProductFindByIdUpdate: jest.fn(),
  },
}));

const subject = jest.mocked(subjectApi);

const saveStore = jest.fn();
const providerConnections = jest.mocked(subjectApi.providerConnections);
const path = "/ru/ecommerce/stores/shop";
const props = {
  ecommerceModuleStoreSlug: "shop",
  language: "ru",
  isServer: true,
  dataSource: "props" as const,
  data: { id: "store-widget" } as IWidget,
};
const walletProps = {
  data: props.data,
  language: props.language,
  isServer: props.isServer,
  dataSource: props.dataSource,
  ecommerceModuleStoreId: "store-1",
};
const companyAccounts =
  "/ru/rbac/subjects/ecommerce-module/stores/store-1/billing-module/wallets";
const ownerStore = {
  id: "store-1",
  slug: "shop",
  title: "Лавка",
  variants: ["owner"],
};

const managedProduct: IStoreProduct = {
  product: {
    id: "product-1",
    slug: "cover",
    adminTitle: "Cover",
    title: { ru: "Обложка" },
    shortDescription: { ru: "По фотографии товара" },
    description: {
      ru: JSON.stringify({
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                marks: [{ type: "bold" }],
                text: "Твёрдая обложка",
              },
            ],
          },
        ],
      }),
    },
    kind: "service",
    type: "one_off",
    updatedAt: "2026-11-20T12:00:00.000Z",
  },
  productPrices: [],
  offers: [
    {
      id: "offer-1",
      sku: "COVER-01",
      variant: "default",
      configurationKey: "",
      editable: true,
      prices: [],
    },
  ],
};

function useStoreData(store: typeof ownerStore) {
  subject.ecommerceModuleStoreFindById.mockReturnValue({
    data: store,
  } as ReturnType<typeof subject.ecommerceModuleStoreFindById>);
}

beforeAll(() => {
  global.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  window.history.replaceState(null, "", path);
  mockWalletById.mockReset().mockReturnValue({ data: assignedWallet });
  mockStoreWallets.mockReset().mockReturnValue({ data: [] });
  mockStoreAssignments.mockReset().mockReturnValue({ data: [] });
  mockWalletAccounts.mockReset().mockReturnValue({
    data: { wallets: [], currencies: [], stores: [], offers: [] },
  });
  mockWalletWrite.mockReset().mockResolvedValue({ id: "revenue-assignment" });
  mockAuthenticated = true;
  mockStoreDescription = null;
  mockStoreUpdatedAt = undefined;
  mockStoreEnglishTitle = "Shop";
  useStoreData(ownerStore);
  subject.ecommerceModuleStoreFindByIdProductCount.mockReturnValue({
    data: { count: 2 },
  } as ReturnType<typeof subject.ecommerceModuleStoreFindByIdProductCount>);
  subject.ecommerceModuleStoreFindByIdOrderCount.mockReturnValue({
    data: { count: 0 },
  } as ReturnType<typeof subject.ecommerceModuleStoreFindByIdOrderCount>);
  subject.ecommerceModuleStoreFindByIdCrmModuleTaskCount.mockReturnValue({
    data: { count: 37 },
  } as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdCrmModuleTaskCount
  >);
  saveStore.mockReset().mockResolvedValue({ id: "store-1", slug: "shop" });
  jest.mocked(subjectApi.ecommerceModuleStoreFindByIdUpdate).mockReturnValue({
    mutateAsync: saveStore,
  } as unknown as ReturnType<
    typeof subjectApi.ecommerceModuleStoreFindByIdUpdate
  >);
  subject.ecommerceModuleStoreFindByIdProductFind.mockReturnValue({
    data: { items: [managedProduct], total: 1 },
  } as unknown as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdProductFind
  >);
  subject.ecommerceModuleStoreFindByIdProductFindById.mockReturnValue({
    data: {
      ...managedProduct,
      canEditProduct: true,
      funnels: [{ id: "funnel-1", slug: "covers", title: "Дизайн обложки" }],
      orders: {
        items: [
          {
            id: "order-1",
            type: "one_off",
            status: "paid",
            createdAt: "2026-11-21T12:00:00.000Z",
            quantity: 1,
          },
        ],
      },
    },
  } as unknown as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdProductFindById
  >);
  subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions.mockReturnValue({
    data: { canManageEmployees: true, employees: [], currencies: [] },
  } as unknown as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions
  >);
  subject.ecommerceModuleStoreFindByIdEmployeeCreate.mockReturnValue({
    mutateAsync: jest.fn(),
  } as unknown as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdEmployeeCreate
  >);
  subject.ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate.mockReturnValue(
    {
      mutateAsync: jest.fn(),
    } as unknown as ReturnType<
      typeof subject.ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate
    >,
  );
  subject.ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen.mockReturnValue(
    {
      mutateAsync: jest.fn(),
    } as unknown as ReturnType<
      typeof subject.ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen
    >,
  );
  subject.ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate.mockReturnValue(
    {
      mutateAsync: jest.fn(),
    } as unknown as ReturnType<
      typeof subject.ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate
    >,
  );
  jest
    .mocked(subjectApi.ecommerceModuleStoreFindByIdProductCreate)
    .mockReturnValue(
      {} as ReturnType<
        typeof subjectApi.ecommerceModuleStoreFindByIdProductCreate
      >,
    );
  providerConnections.mockReturnValue({
    data: {
      connections: [],
      assignments: [],
      assistants: [],
      operations: [],
      nextCursor: null,
    },
  } as unknown as ReturnType<typeof subjectApi.providerConnections>);
  window.history.replaceState({}, "", path);
});

it("renders the store overview with linked totals and its own navigation", () => {
  render(<Overview variant={overviewVariant} {...props} />);

  expect(mockPresentationFind).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [{ column: "widgetId", method: "eq", value: "store-widget" }],
      },
    },
  });
  expect(mockFindStore).toHaveBeenCalledWith({
    params: {
      limit: 1,
      filters: { and: [{ column: "slug", method: "eq", value: "shop" }] },
    },
  });
  expect(subject.ecommerceModuleStoreFindById).toHaveBeenCalledWith({
    id: "owner",
    ecommerceModuleStoreId: "store-1",
    params: { tasks: false },
  });
  expect(
    screen.getByRole("heading", { level: 1, name: "Лавка" }),
  ).toBeInTheDocument();

  const sections = {
    Обзор: "",
    Товары: "/products",
    Сотрудники: "/employees",
    Задачи: "/crm",
    Воронки: "/crm/funnels",
    Заказы: "/orders",

    Настройки: "/settings",
  };
  expect(screen.getByRole("link", { name: "Счета" })).toHaveAttribute(
    "href",
    companyAccounts,
  );
  for (const [name, route] of Object.entries(sections)) {
    expect(screen.getByRole("link", { name })).toHaveAttribute(
      "href",
      `${path}${route}`,
    );
  }
  expect(screen.getByRole("link", { name: "Обзор" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const totals = within(
    screen.getByRole("region", { name: "Показатели магазина" }),
  );
  expect(totals.getAllByRole("link")).toHaveLength(3);
  expect(totals.getByRole("link", { name: "Товары 2" })).toHaveAttribute(
    "href",
    path + "/products",
  );
  expect(totals.getByRole("link", { name: "Заказы 0" })).toHaveAttribute(
    "href",
    path + "/orders",
  );
  expect(totals.getByRole("link", { name: "Задачи 37" })).toHaveAttribute(
    "href",
    path + "/crm",
  );
  expect(screen.queryByRole("form", { name: "Настройки магазина" })).toBeNull();
  expect(
    subject.ecommerceModuleStoreFindByIdProductFind,
  ).not.toHaveBeenCalled();
  expect(
    subject.ecommerceModuleStoreFindByIdCrmModuleTaskOptions,
  ).not.toHaveBeenCalled();
  expect(
    subjectApi.ecommerceModuleStoreFindByIdProductCreate,
  ).not.toHaveBeenCalled();
  expect(providerConnections).not.toHaveBeenCalled();
});

const assignedWallet = {
  storeId: "store-1",
  id: "payout-wallet",
  currencyIds: ["usd-id"],
  title: "Расчёты",
  bank: { id: "bank", title: "Банк" },
  balances: [
    {
      currencyId: "usd-id",
      code: "USD",
      acceptsTransfers: true,
      available: "0.01705561",
      total: "2.01705561",
      held: "2",
      roles: ["revenue", "work-funding"],
    },
  ],
};

it("opens two accounts of one company through separate rows with no secondary actions", () => {
  const other = {
    ...assignedWallet,
    id: "second-1234",
    title: "Резерв",
    currencyIds: ["rub-id"],
    balances: [
      { ...assignedWallet.balances[0], code: "RUB", currencyId: "rub-id" },
    ],
  };
  mockStoreWallets.mockReturnValue({ data: [assignedWallet, other] });
  render(<StoreWallets variant={storeWalletsVariant} {...walletProps} />);
  expect(screen.getByRole("link", { name: "Счета" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(screen.getByRole("link", { name: "Расчёты" })).toHaveAttribute(
    "href",
    companyAccounts + "/payout-wallet",
  );
  expect(screen.getByRole("link", { name: "Резерв" })).toHaveAttribute(
    "href",
    companyAccounts + "/second-1234",
  );
  expect(screen.getByText("0,01705561 USD")).toBeVisible();
  expect(
    screen.queryByRole("navigation", { name: "Разделы счёта" }),
  ).toBeNull();
  expect(screen.queryByRole("button", { name: /Отключить/ })).toBeNull();
  expect(
    screen.queryByRole("link", { name: /Пополнить|Баланс и операции/ }),
  ).toBeNull();
  expect(screen.queryByRole("tab", { name: "Банковские услуги" })).toBeNull();
});

const bankReserve = {
  ...assignedWallet,
  bank: null,
  balances: assignedWallet.balances.map((row) => ({
    ...row,
    roles: ["bank-settlement"],
  })),
};

it("shows a bank's own reserve without an unconnected bank warning", () => {
  mockWalletById.mockReturnValue({ data: bankReserve });
  render(
    <StoreWallets
      variant={storeWalletsVariant}
      {...walletProps}
      billingModuleWalletId={bankReserve.id}
    />,
  );
  const balance = within(screen.getByRole("region", { name: "Остаток счёта" }));
  expect(balance.getByText("0,01705561 USD")).toBeVisible();
  expect(balance.getByText("Расчётный счёт банка")).toBeVisible();
  expect(balance.queryByText(/Банк не подключён/)).toBeNull();
  expect(balance.queryByRole("link")).toBeNull();
  expect(
    screen.queryByRole("heading", { name: "Последние операции" }),
  ).toBeNull();
});

it("shows the reserve assignment in the account list without an empty bank label", () => {
  mockStoreWallets.mockReturnValue({ data: [bankReserve] });
  render(<StoreWallets variant={storeWalletsVariant} {...walletProps} />);
  const row = screen.getByRole("link", { name: "Расчёты" });
  expect(row).toHaveTextContent("Расчётный счёт банка");
  expect(row).not.toHaveTextContent("Без банка");
});

it("does not ask a bank to enrol its own settlement account with itself", () => {
  mockWalletAccounts.mockReturnValue({
    data: {
      ...revenueOverview,
      servicingBanks: [{ id: bankReserve.storeId, title: "Лавка" }],
    },
  });
  mockWalletById.mockReturnValue({ data: bankReserve });
  walletSettings();
  expect(
    screen.getByRole("button", { name: "Сохранить валюты" }),
  ).toBeVisible();
  expect(screen.queryByRole("button", { name: "Подключить банк" })).toBeNull();
  expect(
    screen.queryByText(
      /Без банка|Банк не подключён|Нет банков с опубликованными услугами/,
    ),
  ).toBeNull();
});

it("requires a bank choice even if the company has only one option", async () => {
  HTMLElement.prototype.scrollIntoView = jest.fn();
  mockWalletAccounts.mockReturnValue({
    data: { ...revenueOverview, servicingBanks: [assignedWallet.bank] },
  });
  mockWalletById.mockReturnValue({ data: { ...assignedWallet, bank: null } });
  walletSettings();
  const connect = screen.getByRole("button", { name: "Подключить банк" });
  expect(connect).toBeDisabled();
  fireEvent.keyDown(
    screen.getByRole("combobox", { name: "Обслуживающий банк" }),
    { key: "Enter" },
  );
  fireEvent.click(
    await screen.findByRole("option", { name: assignedWallet.bank.title }),
  );
  expect(connect).toBeEnabled();
});

it("explains company assignments separately from the currency selector", () => {
  mockWalletAccounts.mockReturnValue({ data: revenueOverview });
  mockWalletById.mockReturnValue({
    data: {
      ...assignedWallet,
      currencyIds: ["rub-id", "usd-id"],
      balances: [
        {
          currencyId: "rub-id",
          code: "RUB",
          available: "0",
          total: "0",
          held: "0",
          roles: [],
          acceptsTransfers: false,
        },
        ...assignedWallet.balances,
      ],
    },
  });
  render(
    <StoreWallets
      variant={storeWalletsVariant}
      {...walletProps}
      billingModuleWalletId={assignedWallet.id}
    />,
  );
  const balance = within(screen.getByRole("region", { name: "Остаток счёта" }));
  const assignments = balance.getByLabelText("Назначения счёта");
  expect(assignments).toHaveTextContent("Поступления за заказы");
  expect(assignments).toHaveTextContent("Списания за работу сотрудников");
  expect(within(assignments).getAllByText("USD")).toHaveLength(2);
  expect(within(assignments).queryByText("RUB")).toBeNull();
  const usd = balance.getByRole("button", { name: /^USD/ });
  expect(usd).not.toHaveTextContent(/Приём платежей|Оплата работ/);
  fireEvent.click(usd);
  expect(assignments).toBeVisible();
});

it("keeps the balance visible without offering funding in an unsupported currency", () => {
  mockWalletById.mockReturnValue({
    data: {
      ...assignedWallet,
      balances: assignedWallet.balances.map((balance) => ({
        ...balance,
        acceptsTransfers: false,
      })),
    },
  });
  render(
    <StoreWallets
      variant={storeWalletsVariant}
      {...walletProps}
      billingModuleWalletId={assignedWallet.id}
    />,
  );
  expect(screen.getByText("0,01705561 USD")).toBeVisible();
  expect(screen.queryByRole("link", { name: "Пополнить" })).toBeNull();
});

it("keeps the company header and the account navigation on balance without shortcuts", () => {
  const account = companyAccounts + "/" + assignedWallet.id;
  window.history.replaceState(null, "", account);
  mockWalletAccounts.mockReturnValue({ data: revenueOverview });
  render(
    <StoreWallets
      variant={storeWalletsVariant}
      {...walletProps}
      billingModuleWalletId={assignedWallet.id}
    />,
  );
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Лавка");
  expect(screen.getByRole("heading", { name: "Расчёты" })).toBeVisible();
  const company = within(
    screen.getByRole("navigation", { name: "Разделы магазина" }),
  );
  expect(company.getByRole("link", { name: "Счета" })).toHaveAttribute(
    "href",
    companyAccounts,
  );
  expect(company.getByRole("link", { name: "Счета" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const accountNav = within(
    screen.getByRole("navigation", { name: "Разделы счёта" }),
  );
  expect(accountNav.queryByRole("link", { name: "Обмен" })).toBeNull();
  expect(screen.getByRole("link", { name: "Перевести" })).toHaveAttribute(
    "href",
    account + "/transfer?currencyId=usd-id",
  );
  expect(
    screen.queryByText(/Выплатить|Пополнить|Доступно · USD|Последние операции/),
  ).toBeNull();
  expect(screen.queryByText("Банк")).toBeNull();
  expect(screen.getByText(assignedWallet.id)).toBeVisible();
  for (const suffix of ["", "/transactions", "/settings"]) {
    const links = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href") === account + suffix);
    expect(links).toHaveLength(1);
    expect(accountNav.getAllByRole("link")).toContain(links[0]);
  }
});

it("saves the company account name independently of currencies and servicing", async () => {
  mockWalletAccounts.mockReturnValue({
    data: { ...revenueOverview, servicingBanks: [assignedWallet.bank] },
    refetch: jest.fn(),
  });
  mockWalletById.mockReturnValue({ data: assignedWallet, refetch: jest.fn() });
  mockWalletWrite.mockResolvedValueOnce({ id: assignedWallet.id });
  walletSettings();
  const field = screen.getByRole("textbox", { name: "Название счёта" });
  expect(field).toHaveValue("Расчёты");
  expect(
    screen.getByRole("combobox", { name: "Обслуживающий банк" }),
  ).toHaveTextContent("Банк");
  expect(screen.queryByText(/Номер счёта|Отключить обслуживание/)).toBeNull();
  fireEvent.change(field, { target: { value: "  Рабочий счёт  " } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить название" }));
  await screen.findByText("Сохранено.");
  expect(mockWalletWrite).toHaveBeenCalledWith({
    id: "owner",
    ecommerceModuleStoreId: assignedWallet.storeId,
    billingModuleWalletId: assignedWallet.id,
    data: { title: "Рабочий счёт" },
  });
});

it("keeps cached balances during a transient read failure and clears them after access is revoked", () => {
  mockStoreWallets.mockReturnValue({
    data: [assignedWallet],
    isError: true,
    error: { status: 503 },
  });
  const { rerender } = render(
    <StoreWallets variant={storeWalletsVariant} {...walletProps} />,
  );
  expect(screen.getByRole("button", { name: "Повторить" })).toBeVisible();
  expect(screen.getByText("0,01705561 USD")).toBeVisible();
  mockStoreWallets.mockReturnValue({
    data: [assignedWallet],
    isError: true,
    error: { status: 403 },
  });
  rerender(<StoreWallets variant={storeWalletsVariant} {...walletProps} />);
  expect(screen.queryByText("0,01705561 USD")).toBeNull();
  expect(screen.queryByRole("link", { name: "Пополнить в USD" })).toBeNull();
  expect(mockReplace).not.toHaveBeenCalled();
  expect(screen.getByRole("link", { name: "Счета" })).toBeVisible();
  expect(screen.getByRole("alert")).toBeVisible();
});

it("loads company settings without requesting account data on the general tab", () => {
  render(<Settings variant={settingsVariant} {...props} />);
  expect(screen.getByRole("link", { name: "Счета" })).toHaveAttribute(
    "href",
    companyAccounts,
  );
  expect(screen.queryByRole("button", { name: "Создать счёт" })).toBeNull();
  expect(screen.queryByText("Предложения и тарифы банка")).toBeNull();
  expect(mockStoreWallets).not.toHaveBeenCalled();
  expect(mockWalletAccounts).not.toHaveBeenCalled();
});

const existingRevenue = {
  id: "revenue-assignment",
  storeId: "store-1",
  walletId: assignedWallet.id,
  role: "revenue",
  currencyId: "usd-id",
  sharedRevenue: true,
};

const revenueOverview = {
  stores: [{ id: "store-1", title: "Shop" }],
  wallets: [
    {
      id: assignedWallet.id,
      title: assignedWallet.title,
      currencyIds: ["usd-id"],
    },
    {
      id: "other-shop-wallet",
      title: "Выручка другого магазина",
      currencyIds: ["rub-id"],
    },
  ],
  offers: [],
  currencies: [
    { id: "usd-id", code: "USD" },
    { id: "rub-id", code: "RUB" },
  ],
};

it("creates a dedicated revenue account from an explicit currency and shows the updated balance", async () => {
  mockWalletAccounts.mockReturnValue({ data: revenueOverview });
  mockWalletWrite.mockImplementationOnce(async () => {
    mockStoreWallets.mockReturnValue({ data: [assignedWallet] });
    mockStoreAssignments.mockReturnValue({ data: [existingRevenue] });
    return { id: existingRevenue.id };
  });
  render(<StoreWallets variant={storeWalletsVariant} {...walletProps} />);

  const heading = screen.getByRole("heading", { name: "Счета" });
  const trigger = within(heading.parentElement!).getByRole("button", {
    name: "Создать счёт",
  });
  expect(screen.getByText("У компании пока нет счетов.")).toBeVisible();
  expect(
    screen.queryByRole("combobox", { name: "Валюта платежей" }),
  ).toBeNull();
  fireEvent.click(trigger);
  const dialog = within(screen.getByRole("dialog", { name: "Создать счёт" }));
  const currency = dialog.getByRole("combobox", { name: "Валюта платежей" });
  const create = dialog.getByRole("button", { name: "Создать счёт" });
  expect(currency).toHaveTextContent("Выберите валюту");
  expect(create).toBeDisabled();
  expect(dialog.queryByText("Выручка другого магазина")).toBeNull();
  expect(mockWalletWrite).not.toHaveBeenCalled();

  fireEvent.keyDown(currency, { key: "u" });
  expect(currency).toHaveTextContent("USD");
  fireEvent.click(create);
  await screen.findByText("Счёт создан.");
  expect(mockWalletWrite).toHaveBeenCalledTimes(1);
  expect(mockWalletWrite).toHaveBeenCalledWith({
    id: "owner",
    ecommerceModuleStoreId: "store-1",
    data: {
      currencyId: "usd-id",
    },
  });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText("0,01705561 USD")).toBeVisible();
  expect(screen.getAllByRole("link", { name: "Расчёты" })).toHaveLength(1);

  fireEvent.click(trigger);
  const reopened = within(screen.getByRole("dialog"));
  const nextCurrency = reopened.getByRole("combobox", {
    name: "Валюта платежей",
  });
  expect(nextCurrency).toHaveTextContent("Выберите валюту");
  expect(reopened.getByRole("button", { name: "Создать счёт" })).toBeDisabled();
  fireEvent.keyDown(nextCurrency, { key: "r" });
  expect(nextCurrency).toHaveTextContent("RUB");
  fireEvent.click(reopened.getByRole("button", { name: "Отмена" }));
  fireEvent.click(trigger);
  const reset = within(screen.getByRole("dialog")).getByRole("combobox", {
    name: "Валюта платежей",
  });
  fireEvent.keyDown(reset, { key: "u" });
  expect(reset).toHaveTextContent("Выберите валюту");
});

it("keeps the selected currency when the store account command fails", async () => {
  mockWalletAccounts.mockReturnValue({ data: revenueOverview });
  mockWalletWrite.mockRejectedValueOnce(new Error("offline"));
  render(<StoreWallets variant={storeWalletsVariant} {...walletProps} />);
  fireEvent.click(screen.getByRole("button", { name: "Создать счёт" }));
  const dialog = within(screen.getByRole("dialog"));
  const currency = dialog.getByRole("combobox", { name: "Валюта платежей" });
  fireEvent.keyDown(currency, { key: "u" });
  const create = dialog.getByRole("button", { name: "Создать счёт" });
  fireEvent.click(create);
  expect(create).toBeDisabled();
  expect(await dialog.findByRole("alert")).toHaveTextContent(
    "Не удалось создать счёт.",
  );
  expect(currency).toHaveTextContent("USD");
  expect(create).toBeEnabled();
});

function walletSettings() {
  window.history.replaceState(
    null,
    "",
    companyAccounts + "/" + assignedWallet.id + "/settings",
  );
  return render(
    <StoreWallets
      variant={storeWalletsVariant}
      {...walletProps}
      billingModuleWalletId={assignedWallet.id}
    />,
  );
}

it("shows only the selected account's assignments and disconnects its payment link from account settings", async () => {
  mockWalletAccounts.mockReturnValue({ data: revenueOverview });
  mockStoreAssignments.mockReturnValue({
    data: [
      existingRevenue,
      {
        ...existingRevenue,
        id: "another",
        walletId: "other-shop-wallet",
        role: "commission",
        currencyId: "rub-id",
        sharedRevenue: undefined,
      },
    ],
  });
  walletSettings();
  expect(
    screen.getByText("Этот счёт также принимает выручку другого магазина."),
  ).toBeVisible();
  expect(screen.queryByText("Банковская комиссия · RUB")).toBeNull();
  const disconnect = await screen.findByRole("button", {
    name: "Отключить · Приём платежей · USD",
  });
  fireEvent.click(disconnect);
  expect(disconnect).toBeDisabled();
  await screen.findByText("Счёт отключён.");
  expect(mockWalletWrite).toHaveBeenCalledWith({
    id: "owner",
    ecommerceModuleStoreId: "store-1",
    billingModuleWalletAssignmentId: existingRevenue.id,
    data: {
      walletId: assignedWallet.id,
    },
  });
});

it("assigns the company account to work without choosing another source", async () => {
  mockWalletAccounts.mockReturnValue({ data: revenueOverview });
  mockStoreAssignments.mockReturnValue({ data: [existingRevenue] });
  mockWalletById.mockReturnValue({
    data: {
      ...assignedWallet,
      balances: [{ ...assignedWallet.balances[0], roles: ["revenue"] }],
    },
  });
  walletSettings();
  fireEvent.click(
    screen.getByRole("button", { name: "Назначить для оплаты работ" }),
  );
  expect(await screen.findByText("Назначение сохранено.")).toBeVisible();
  expect(mockWalletWrite).toHaveBeenCalledWith({
    id: "owner",
    ecommerceModuleStoreId: "store-1",
    data: {
      walletId: assignedWallet.id,
      currencyId: "usd-id",
      role: "work-funding",
      sourceStoreId: "store-1",
    },
  });
});

it("offers bank services and external work funding only under separate company settings", async () => {
  mockWalletAccounts.mockReturnValue({ data: revenueOverview });
  render(<Settings variant={settingsVariant} {...props} />);
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Банковские услуги" }), {
    button: 0,
  });
  expect(
    await screen.findByRole("heading", { name: "Предложения и тарифы банка" }),
  ).toBeVisible();
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Оплата работ" }), {
    button: 0,
  });
  expect(
    screen.queryByRole("heading", { name: "Предложения и тарифы банка" }),
  ).toBeNull();
  expect(screen.queryByRole("combobox", { name: "Назначение" })).toBeNull();
  const account = screen.getByRole("combobox", { name: "Счёт" });
  const assign = screen.getByRole("button", { name: "Назначить счёт" });
  expect(assign).toBeDisabled();
  fireEvent.keyDown(account, { key: "р" });
  expect(account).toHaveTextContent(assignedWallet.title);
  expect(screen.queryByRole("combobox", { name: "Валюта" })).toBeNull();
  fireEvent.click(assign);

  await screen.findByText("Назначение сохранено.");
  expect(mockWalletWrite).toHaveBeenCalledWith({
    id: "owner",
    ecommerceModuleStoreId: "store-1",
    data: {
      role: "work-funding",
      walletId: assignedWallet.id,
      currencyId: "usd-id",
    },
  });
});

it("reports a denied assignments request without hiding the accounts section", () => {
  mockWalletAccounts.mockReturnValue({ data: revenueOverview });
  mockStoreWallets.mockReturnValue({ data: [assignedWallet] });
  mockStoreAssignments.mockReturnValue({ data: [existingRevenue] });
  const { rerender } = render(
    <StoreWallets
      variant={storeWalletsVariant}
      {...walletProps}
      language="en"
    />,
  );
  expect(screen.getByRole("button", { name: "Create account" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Расчёты" })).toBeVisible();

  mockStoreAssignments.mockReturnValue({
    data: [existingRevenue],
    isError: true,
    error: { status: 403 },
  });
  rerender(
    <StoreWallets
      variant={storeWalletsVariant}
      {...walletProps}
      language="en"
    />,
  );
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Account management is unavailable.",
  );
  expect(
    screen.queryByText("This account also receives revenue for another store."),
  ).toBeNull();
  expect(screen.getByText("0.01705561 USD")).toBeVisible();
  expect(screen.getByRole("heading", { name: "Accounts" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Accounts" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(mockReplace).not.toHaveBeenCalled();
});

it("loads accounts independently of the CRM navigation and retries the failed wallet request", () => {
  subject.ecommerceModuleStoreFindById.mockReturnValue({
    isPending: true,
  } as ReturnType<typeof subject.ecommerceModuleStoreFindById>);
  mockStoreWallets.mockReturnValue({ isPending: true });
  const { rerender } = render(
    <StoreWallets variant={storeWalletsVariant} {...walletProps} />,
  );
  expect(screen.getByRole("status")).toBeVisible();
  const refetch = jest.fn();
  mockStoreWallets.mockReturnValue({
    isError: true,
    error: new Error("offline"),
    refetch,
  });
  rerender(<StoreWallets variant={storeWalletsVariant} {...walletProps} />);
  fireEvent.click(screen.getByRole("button", { name: "Повторить" }));
  expect(refetch).toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
});

it("shows overview totals to a store manager without catalog editing rights", () => {
  useStoreData({ ...ownerStore, variants: ["crm-manager"] });
  render(<Overview variant={overviewVariant} {...props} language="en" />);
  expect(screen.getByRole("link", { name: "Orders 0" })).toHaveAttribute(
    "href",
    "/en/ecommerce/stores/shop/orders",
  );
  expect(screen.queryByRole("link", { name: "Settings" })).toBeNull();
});

it("keeps store totals private for a visitor", () => {
  mockAuthenticated = false;
  render(<Overview variant={overviewVariant} {...props} />);
  expect(mockReplace).toHaveBeenCalledWith(path + "/products");
  expect(
    screen.queryByRole("region", { name: "Показатели магазина" }),
  ).toBeNull();
});

it("shows a retry action when the total request fails", () => {
  const refetch = jest.fn();
  subject.ecommerceModuleStoreFindByIdOrderCount.mockReturnValue({
    isError: true,
    error: new Error("network"),
    refetch,
  } as unknown as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdOrderCount
  >);
  render(<Overview variant={overviewVariant} {...props} />);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Не удалось загрузить показатель",
  );
  const totals = within(
    screen.getByRole("region", { name: "Показатели магазина" }),
  );
  expect(totals.getAllByRole("link")).toHaveLength(3);
  expect(totals.getByText("2")).toBeVisible();
  expect(totals.getByText("37")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Повторить" }));
  expect(refetch).toHaveBeenCalledTimes(1);
});

it("retains product and task totals and a link to orders when the order total is denied", () => {
  subject.ecommerceModuleStoreFindByIdOrderCount.mockReturnValue({
    isError: true,
    error: { status: 403 },
    data: { count: 777 },
  } as unknown as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdOrderCount
  >);
  render(<Overview variant={overviewVariant} {...props} />);
  const totals = within(
    screen.getByRole("region", { name: "Показатели магазина" }),
  );
  expect(totals.getByRole("alert")).toHaveTextContent(
    "У вас нет доступа к этому показателю",
  );
  expect(totals.queryByText("777")).toBeNull();
  expect(totals.getByText("2")).toBeVisible();
  expect(totals.getByText("37")).toBeVisible();
  expect(totals.getByRole("link", { name: /Заказы/ })).toHaveAttribute(
    "href",
    path + "/orders",
  );
});

it("uses the second routed store for the shared header and its links", () => {
  const { container } = render(
    <Products
      variant={productsVariant}
      {...props}
      ecommerceModuleStoreSlug="atelier"
    />,
  );
  const heading = screen.getByRole("heading", { name: "Ателье" });
  expect(heading.closest('[data-model="store"]')).toHaveAttribute(
    "data-id",
    "store-2",
  );
  expect(
    heading.closest(
      '[data-model="widget"][data-variant="store-header-default"]',
    ),
  ).toHaveAttribute("data-id", "header-widget");
  expect(
    container.querySelector(
      '[data-model="store"][data-variant="header-default"]',
    ),
  ).toContainElement(heading);
  expect(screen.getByRole("link", { name: "Товары" })).toHaveAttribute(
    "href",
    "/ru/ecommerce/stores/atelier/products",
  );
  expect(
    screen.queryByRole("link", { name: "Настройки" }),
  ).not.toBeInTheDocument();
});

it("saves changed store translations and keeps other locales and fields", async () => {
  render(<Settings variant={settingsVariant} {...props} />);
  const submit = screen.getByRole("button", { name: "Сохранить изменения" });
  expect(submit).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox", { name: "Название" }), {
    target: { value: "Фотолавка" },
  });
  fireEvent.keyDown(screen.getByRole("tab", { name: "Английский" }), {
    key: "Enter",
  });
  expect(screen.getByRole("textbox", { name: "Название" })).toHaveValue("Shop");
  fireEvent.change(screen.getByRole("textbox", { name: "Краткое описание" }), {
    target: { value: "" },
  });
  fireEvent.click(submit);
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Настройки сохранены.",
  );
  expect(saveStore).toHaveBeenCalledWith({
    id: "owner",
    ecommerceModuleStoreId: "store-1",
    data: {
      title: { ru: "Фотолавка", en: "Shop", fr: "Boutique" },
      shortDescription: { en: "" },
    },
  });
  expect(mockRefresh).toHaveBeenCalled();
});

it("displays saved formatted descriptions in the editor and preserves them on unrelated changes", async () => {
  mockStoreDescription = {
    ru: JSON.stringify({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Описание с форматированием" }],
        },
      ],
    }),
  };
  render(<Settings variant={settingsVariant} {...props} />);
  const description = await screen.findByText("Описание с форматированием");
  expect(description.closest("[contenteditable=true]")).toBeInTheDocument();
  fireEvent.change(
    screen.getByRole("textbox", { name: "Внутреннее название" }),
    {
      target: { value: "Updated admin name" },
    },
  );
  fireEvent.click(screen.getByRole("button", { name: "Сохранить изменения" }));
  await screen.findByRole("status");
  expect(saveStore.mock.calls[0][0].data).toEqual({
    adminTitle: "Updated admin name",
  });
});

it("opens legacy multiline text and empty translations in the full editor without changing them", async () => {
  mockStoreDescription = { ru: "Первая строка\nВторая строка" };
  render(<Settings variant={settingsVariant} {...props} />);
  const first = await screen.findByText("Первая строка");
  expect(first.closest("[contenteditable=true]")).toContainElement(
    screen.getByText("Вторая строка"),
  );
  expect(
    screen.getByRole("button", { name: "Сохранить изменения" }),
  ).toBeDisabled();
  fireEvent.keyDown(screen.getByRole("tab", { name: "Английский" }), {
    key: "Enter",
  });
  await waitFor(() =>
    expect(
      screen
        .getByRole("tabpanel", { name: "Английский" })
        .querySelector("[contenteditable=true]"),
    ).toBeInTheDocument(),
  );
  expect(
    screen.getByRole("button", { name: "Сохранить изменения" }),
  ).toBeDisabled();
});

it("saves an edit made inside the formatted description", async () => {
  mockStoreDescription = {
    ru: JSON.stringify({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Первое описание" }],
        },
      ],
    }),
    en: "English description",
  };
  render(<Settings variant={settingsVariant} {...props} />);
  const paragraph = await screen.findByText("Первое описание");
  const editor = paragraph.closest("[contenteditable=true]")!;
  paragraph.textContent = "Новое описание";
  fireEvent.input(editor);
  const submit = screen.getByRole("button", { name: "Сохранить изменения" });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  await screen.findByRole("status");
  const descriptions = saveStore.mock.calls[0][0].data.description;
  expect(JSON.parse(descriptions.ru).content[0].content[0].text).toBe(
    "Новое описание",
  );
  expect(descriptions.en).toBe("English description");
});

it("opens the saved locale-specific store address after a rename", async () => {
  saveStore.mockResolvedValue({ id: "store-1", slug: "photo-shop" });
  render(<Settings variant={settingsVariant} {...props} language="en" />);
  fireEvent.change(screen.getByRole("textbox", { name: "Store URL slug" }), {
    target: { value: "photo-shop" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() =>
    expect(mockReplace).toHaveBeenCalledWith(
      "/en/ecommerce/stores/photo-shop/settings",
    ),
  );
  expect(saveStore.mock.calls[0][0].data).toEqual({ slug: "photo-shop" });
});

it("keeps the typed slug after a conflict and allows another attempt", async () => {
  saveStore.mockRejectedValueOnce(
    Object.assign(new Error("Conflict error. Entity already exists"), {
      status: 409,
    }),
  );
  render(<Settings variant={settingsVariant} {...props} />);
  const slug = screen.getByRole("textbox", { name: "Адрес магазина" });
  fireEvent.change(slug, { target: { value: "taken" } });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить изменения" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Этот адрес магазина уже занят",
  );
  expect(slug).toHaveValue("taken");
  expect(mockReplace).not.toHaveBeenCalled();
});

it("keeps edits on a stale version and retries with the refreshed translations and version", async () => {
  const initial = "2026-11-23T12:00:00.000Z";
  const latest = "2026-11-23T12:01:00.000Z";
  mockStoreUpdatedAt = new Date(initial);
  saveStore.mockRejectedValueOnce(
    Object.assign(new Error("Conflict error. Store settings have changed"), {
      status: 409,
    }),
  );
  const view = <Settings variant={settingsVariant} {...props} />;
  const { rerender } = render(view);
  const name = screen.getByRole("textbox", { name: "Название" });
  const submit = screen.getByRole("button", { name: "Сохранить изменения" });
  fireEvent.change(name, { target: { value: "Моя лавка" } });
  mockStoreUpdatedAt = latest;
  mockStoreEnglishTitle = "Updated by another editor";
  rerender(<Settings variant={settingsVariant} {...props} />);
  fireEvent.click(submit);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Настройки магазина изменились.",
  );
  expect(saveStore.mock.calls[0][0].expectedUpdatedAt).toBe(initial);
  expect(submit).toBeDisabled();
  expect(name).toHaveValue("Моя лавка");
  fireEvent.click(
    screen.getByRole("button", { name: "Загрузить актуальные данные" }),
  );
  expect(mockRefresh).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(submit).toBeEnabled());
  expect(name).toHaveValue("Моя лавка");
  fireEvent.click(submit);
  await screen.findByRole("status");
  expect(saveStore.mock.calls[1][0]).toMatchObject({
    expectedUpdatedAt: latest,
    data: {
      title: {
        ru: "Моя лавка",
        en: "Updated by another editor",
        fr: "Boutique",
      },
    },
  });
});

it("does not identify an unrecognized conflict as a duplicate store address", async () => {
  saveStore.mockRejectedValueOnce(
    Object.assign(new Error("Conflict error."), { status: 409 }),
  );
  render(<Settings variant={settingsVariant} {...props} />);
  fireEvent.change(screen.getByRole("textbox", { name: "Адрес магазина" }), {
    target: { value: "shop-new" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Сохранить изменения" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Не удалось сохранить настройки магазина.",
  );
});

it.each([true, false])(
  "keeps store settings read-only without catalog access (authenticated=%s)",
  (authenticated) => {
    mockAuthenticated = authenticated;
    useStoreData({ ...ownerStore, variants: ["crm-manager"] });
    render(<Settings variant={settingsVariant} {...props} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Лавка" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Товары" })).toHaveAttribute(
      "href",
      `${path}/products`,
    );
    expect(
      screen.queryByRole("form", { name: "Настройки магазина" }),
    ).toBeNull();
    expect(
      subjectApi.ecommerceModuleStoreFindByIdUpdate,
    ).not.toHaveBeenCalled();
  },
);

it.each([
  ["#store-products", "/products"],
  ["#store-employees", "/employees"],
  ["#store-workspace", "/crm"],
  ["?view=table&funnel=funnel-1", "/crm?view=table&funnel=funnel-1"],
  [
    "?edit=1&funnel=funnel-1&testTask=test-1#store-workspace",
    "/crm?edit=1&funnel=funnel-1&testTask=test-1",
  ],
  ["?task=task-1&view=table#store-workspace", "/crm/tasks/task-1?view=table"],
])(
  "redirects old store location %s to the dedicated page",
  (oldLocation, nextPath) => {
    window.history.replaceState({}, "", `${path}${oldLocation}`);
    render(<Overview variant={overviewVariant} {...props} />);

    expect(mockReplace).toHaveBeenCalledWith(`${path}${nextPath}`);
  },
);

it("shows the public catalog anonymously and product creation to the store manager", () => {
  mockAuthenticated = false;
  const { unmount } = render(<Products variant={productsVariant} {...props} />);

  expect(subject.ecommerceModuleStoreFindById).not.toHaveBeenCalled();
  const offer = screen
    .getByText("Каталог товара")
    .closest('[data-relation="stores-to-products"]');
  expect(offer).toHaveAttribute("data-id", "offer-public");
  expect(offer?.closest('[data-model="store"]')).toHaveAttribute(
    "data-id",
    "store-1",
  );
  expect(screen.getByRole("link", { name: "Товары" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(screen.queryByRole("link", { name: "Добавить товар" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Задачи" })).toBeNull();
  expect(
    subject.ecommerceModuleStoreFindByIdProductFind,
  ).not.toHaveBeenCalled();
  unmount();

  mockAuthenticated = true;
  render(<Products variant={productsVariant} {...props} />);
  expect(screen.getByRole("link", { name: "Добавить товар" })).toHaveAttribute(
    "href",
    `${path}/products/new`,
  );

  const productLink = screen.getByRole("link", { name: "Обложка" });
  expect(productLink).toHaveAttribute("href", `${path}/products/product-1`);
  expect(productLink).toHaveAccessibleDescription(
    /Тип: Услуга.*Вид предложения: Обычное.*Цена: —/,
  );
  expect(screen.queryByText("Каталог товара")).toBeNull();
});

it("localizes a product kind and shows each distinct offer price with its currency", () => {
  const rubles = {
    attributeId: "rub-price",
    currencyId: "rub",
    currencyTitle: "RUB",
    currencySymbol: "₽",
    amount: "500",
    editable: true,
  };
  const euros = {
    ...rubles,
    attributeId: "eur-price",
    currencyId: "eur",
    currencyTitle: "EUR",
    currencySymbol: "€",
    amount: "12",
  };
  const usd = {
    ...rubles,
    currencyId: "usd",
    currencySymbol: "$",
    currencyTitle: "USD",
  };
  const cad = { ...usd, currencyId: "cad", currencyTitle: "CAD" };
  subject.ecommerceModuleStoreFindByIdProductFind.mockReturnValue({
    data: {
      total: 1,
      items: [
        {
          ...managedProduct,
          offers: [
            {
              ...managedProduct.offers[0],
              prices: [rubles, euros, rubles, usd],
            },
            { ...managedProduct.offers[0], id: "second-offer", prices: [] },
          ],
          productPrices: [cad],
        },
      ],
    },
  } as unknown as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdProductFind
  >);
  render(<Products variant={productsVariant} {...props} language="en" />);
  const row = screen.getByRole("link", { name: "Обложка" });
  expect(
    row.closest(
      '[data-module="ecommerce"][data-model="product"][data-variant="' +
        productsVariant +
        '"]',
    ),
  ).toHaveAttribute("data-id", "product-1");
  expect(within(row).getByText("Service")).toBeVisible();
  expect(within(row).getByText("Standard")).toBeVisible();
  expect(within(row).getAllByText("500 ₽")).toHaveLength(1);
  expect(within(row).getByText("12 €")).toBeVisible();
  expect(within(row).getByText("500 USD")).toBeVisible();
  expect(within(row).getByText("500 CAD")).toBeVisible();
});

it("links to employee details for readers and shows the creation link only to managers", () => {
  subject.ecommerceModuleStoreFindByIdEmployeeFind.mockReturnValue({
    data: {
      items: [
        {
          id: "employee-1",
          name: "Fallback name",
          kind: "ai",
          profile: {
            title: { ru: "Анна", en: "Anna" },
            subtitle: { ru: "Редактор каталога", en: "Catalog editor" },
            slug: "anna-catalog",
            variant: "artificial-intelligence",
          },
        },
        { id: "employee-2", name: "Без профиля", kind: "human" },
      ],
      total: 2,
    },
  } as ReturnType<typeof subject.ecommerceModuleStoreFindByIdEmployeeFind>);
  useStoreData({ ...ownerStore, variants: ["crm-manager"] });
  const { unmount } = render(
    <Employees variant={employeesVariant} {...props} />,
  );

  expect(subject.ecommerceModuleStoreFindByIdEmployeeFind).toHaveBeenCalledWith(
    {
      id: "owner",
      ecommerceModuleStoreId: "store-1",
      params: { limit: 10, offset: 0 },
    },
  );
  const employee = screen.getByRole("link", { name: "Анна" });
  expect(employee).toHaveAttribute("href", `${path}/employees/employee-1`);
  expect(employee).toHaveAccessibleDescription(
    "Редактор каталога anna-catalog Вариант профиля artificial-intelligence",
  );
  const employeeWithoutProfile = screen.getByRole("link", {
    name: "Без профиля",
  });
  expect(employeeWithoutProfile).toHaveAttribute(
    "href",
    `${path}/employees/employee-2`,
  );
  expect(employeeWithoutProfile).not.toHaveAccessibleDescription();
  expect(screen.queryByText("ИИ-сотрудник")).not.toBeInTheDocument();
  expect(screen.queryByText("Тип")).not.toBeInTheDocument();
  expect(screen.getByText("anna-catalog")).toBeInTheDocument();
  expect(screen.getByText("artificial-intelligence")).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Добавить сотрудника" }),
  ).toBeNull();
  unmount();

  useStoreData(ownerStore);
  render(<Employees variant={employeesVariant} {...props} language="en" />);
  const localizedEmployee = screen.getByRole("link", { name: "Anna" });
  expect(localizedEmployee).toHaveAttribute(
    "href",
    "/en/ecommerce/stores/shop/employees/employee-1",
  );
  expect(localizedEmployee).toHaveAccessibleDescription(
    "Catalog editor anna-catalog Profile variant artificial-intelligence",
  );
  expect(screen.getByRole("link", { name: "Add employee" })).toHaveAttribute(
    "href",
    "/en/ecommerce/stores/shop/employees/new",
  );
});

it("navigates to the employee profile after creation", async () => {
  const mutateAsync = jest.fn().mockResolvedValue({
    kind: "create-employee",
    data: { id: "employee-new" },
  });
  subject.ecommerceModuleStoreFindByIdEmployeeCreate.mockReturnValue({
    mutateAsync,
  } as unknown as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdEmployeeCreate
  >);
  render(<EmployeeCreate variant={employeeCreateVariant} {...props} />);

  fireEvent.change(screen.getByLabelText("Имя сотрудника"), {
    target: { value: "Михаил" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Создать сотрудника" }));

  await waitFor(() =>
    expect(mockPush).toHaveBeenCalledWith(`${path}/employees/employee-new`),
  );
  expect(mutateAsync).toHaveBeenCalledWith({
    id: "owner",
    data: {
      storeId: "store-1",
      name: "Михаил",
      operationKey: expect.any(String),
    },
  });
});

it("shows the key for the selected AI employee only to its authorized operator", () => {
  subject.ecommerceModuleStoreFindByIdEmployeeFindById.mockReturnValue({
    data: { id: "agent-2", kind: "ai", name: "Иван" },
  } as ReturnType<typeof subject.ecommerceModuleStoreFindByIdEmployeeFindById>);
  subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind.mockReturnValue({
    data: { items: [] },
  } as unknown as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind
  >);
  const page = () => (
    <EmployeeDetail
      variant={employeeDetailVariant}
      {...props}
      rbacSubjectId="agent-2"
    />
  );
  const { rerender } = render(page());
  expect(screen.getByText("Ключ не задан.")).toBeVisible();
  const connection: NonNullable<
    ReturnType<typeof subjectApi.useSubjectProviderConnection>["data"]
  >["connections"][number] = {
    id: "connection-2",
    identityId: "identity-2",
    subjectId: "agent-2",
    provider: "openai" as const,
    models: [],
    label: "Иван",
    externalAccount: "ivan-account",
    version: "1",
    active: true,
  };
  jest.mocked(subjectApi.useSubjectProviderConnection).withImplementation(
    ({ id, storeId, subjectId }) =>
      ({
        data: {
          connections:
            id === "owner" && storeId === "store-1" && subjectId === "agent-2"
              ? [connection]
              : [],
        },
      }) as ReturnType<typeof subjectApi.useSubjectProviderConnection>,
    () => {
      rerender(page());
      expect(
        screen.getByText("Ключ задан · OpenAI · Иван · ivan-account"),
      ).toBeVisible();
      expect(screen.getByLabelText("Новый API-ключ")).toBeVisible();

      useStoreData({ ...ownerStore, variants: ["crm-manager"] });
      rerender(page());
      expect(
        screen.queryByRole("region", { name: "API-ключ агента" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Новый API-ключ")).toBeNull();
    },
  );
});

it("sets up legacy payouts and hides the controls for a single selected account", async () => {
  HTMLElement.prototype.scrollIntoView = jest.fn();
  const mutateAsync = jest.fn().mockResolvedValue({
    kind: "set-employee-work-wallet",
    data: { walletId: "agent-usd" },
  });
  subject.ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate.mockReturnValue(
    {
      mutateAsync,
    } as unknown as ReturnType<
      typeof subject.ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate
    >,
  );
  subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind.mockReturnValue({
    data: { items: [] },
  } as unknown as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind
  >);
  const employee = {
    id: "employee-1",
    name: "Анна",
    kind: "ai",
    canTrain: false,
  };
  const show = (
    wallets: { id: string; title: string }[],
    selectedWalletId?: string,
    bankStoreId: string | null = "bank",
  ) => {
    subject.ecommerceModuleStoreFindByIdEmployeeFindById.mockReturnValue({
      data: {
        ...employee,
        workPayout: {
          bankStoreId: bankStoreId ?? undefined,
          wallets,
          selectedWalletId,
        },
      },
    } as ReturnType<
      typeof subject.ecommerceModuleStoreFindByIdEmployeeFindById
    >);
    return (
      <EmployeeDetail
        variant={employeeDetailVariant}
        {...props}
        rbacSubjectId={employee.id}
      />
    );
  };
  const { rerender } = render(show([]));
  fireEvent.click(
    screen.getByRole("button", { name: "Подключить счёт для выплат" }),
  );
  await waitFor(() =>
    expect(mutateAsync).toHaveBeenCalledWith({
      id: "owner",
      data: {
        storeId: "store-1",
        subjectId: employee.id,
      },
    }),
  );
  const wallets = [{ id: "agent-usd", title: "Анна USD" }];
  rerender(show([...wallets, { id: "second-usd", title: "Резервный USD" }]));
  expect(
    screen.getByRole("button", { name: "Сохранить счёт для выплат" }),
  ).toBeDisabled();
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Счёт сотрудника" }), {
    key: "Enter",
  });
  fireEvent.keyDown(
    await screen.findByRole("option", { name: "Резервный USD" }),
    { key: "Enter" },
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Сохранить счёт для выплат" }),
  );
  await waitFor(() =>
    expect(mutateAsync).toHaveBeenCalledWith({
      id: "owner",
      data: {
        storeId: "store-1",
        subjectId: employee.id,
        walletId: "second-usd",
      },
    }),
  );
  rerender(show(wallets));
  fireEvent.click(
    screen.getByRole("button", { name: "Сохранить счёт для выплат" }),
  );
  await waitFor(() =>
    expect(mutateAsync).toHaveBeenCalledWith({
      id: "owner",
      data: {
        storeId: "store-1",
        subjectId: employee.id,
        walletId: "agent-usd",
      },
    }),
  );
  rerender(show(wallets, "agent-usd", null));
  expect(screen.getByText(/Банк подключится при первой выплате/)).toBeVisible();
  expect(screen.getByText("Счёт для выплат — Анна USD")).toBeVisible();
  rerender(show(wallets, "agent-usd"));
  expect(
    screen.queryByText(/Банк подключится при первой выплате/),
  ).not.toBeInTheDocument();
  expect(screen.getByText("Счёт для выплат — Анна USD")).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Сохранить счёт для выплат" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("combobox", { name: "Счёт сотрудника" }),
  ).not.toBeInTheDocument();
});

it("keeps current tasks and shows the private chat only when the operator can train the employee", async () => {
  const mutateAsync = jest.fn().mockResolvedValue({
    kind: "open-employee-chat",
    data: { chatId: "chat", threadId: "training-thread" },
  });
  subject.ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate.mockReturnValue(
    {
      mutateAsync,
    } as unknown as ReturnType<
      typeof subject.ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate
    >,
  );
  subject.ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen.mockReturnValue(
    {
      mutateAsync,
    } as unknown as ReturnType<
      typeof subject.ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen
    >,
  );
  subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind.mockReturnValue({
    data: {
      items: [
        {
          id: "task-1",
          label: "Обложка",
          customerName: "Марина",
          stageName: "Дизайн",
          status: "waiting",
        },
      ],
    },
  } as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind
  >);
  subject.ecommerceModuleStoreFindByIdEmployeeFindById.mockReturnValue({
    data: { id: "employee-1", name: "Анна", kind: "human", canTrain: false },
  } as ReturnType<typeof subject.ecommerceModuleStoreFindByIdEmployeeFindById>);
  const { rerender } = render(
    <EmployeeDetail
      variant={employeeDetailVariant}
      {...props}
      rbacSubjectId="employee-1"
    />,
  );

  expect(
    subject.ecommerceModuleStoreFindByIdCrmModuleTaskFind,
  ).toHaveBeenCalledWith({
    id: "owner",
    ecommerceModuleStoreId: "store-1",
    params: {
      assigneeId: "employee-1",
      current: true,
      includeStageNames: true,
      limit: 20,
    },
  });
  expect(screen.getByRole("link", { name: /Обложка/ })).toHaveAttribute(
    "href",
    `${path}/crm/tasks/task-1`,
  );
  expect(
    screen.getByRole("link", { name: /Марина.*Дизайн.*Ожидание/ }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Служебный чат" })).toBeNull();

  subject.ecommerceModuleStoreFindByIdEmployeeFindById.mockReturnValue({
    data: { id: "employee-1", name: "Анна", kind: "ai", canTrain: true },
  } as ReturnType<typeof subject.ecommerceModuleStoreFindByIdEmployeeFindById>);
  rerender(
    <EmployeeDetail
      variant={employeeDetailVariant}
      {...props}
      rbacSubjectId="employee-1"
    />,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Подключить служебный чат" }),
  );
  await waitFor(() =>
    expect(mutateAsync).toHaveBeenCalledWith({
      id: "owner",
      data: {
        storeId: "store-1",
        subjectId: "employee-1",
      },
    }),
  );

  const trainedEmployee = {
    id: "employee-1",
    name: "Анна",
    kind: "ai" as const,
    canTrain: true,
    training: {
      actorProfile: { id: "manager-profile" },
      profileId: "employee-profile",
      chatId: "chat",
      threadId: "training-thread",
    },
  };
  subject.ecommerceModuleStoreFindByIdEmployeeFindById.mockReturnValue({
    data: trainedEmployee,
  } as ReturnType<typeof subject.ecommerceModuleStoreFindByIdEmployeeFindById>);
  rerender(
    <EmployeeDetail
      variant={employeeDetailVariant}
      {...props}
      rbacSubjectId="employee-1"
    />,
  );
  expect(screen.getByText("История служебного чата")).toBeInTheDocument();
  expect(screen.getByText("ИИ-сотрудник")).toBeInTheDocument();
  expect(mockEmployeeConversation).toHaveBeenLastCalledWith(
    expect.objectContaining({
      data: { id: "owner" },
      socialModuleProfile: { id: "manager-profile" },
      socialModuleEmployeeProfileId: "employee-profile",
      socialModuleChatId: "chat",
      socialModuleThreadId: "training-thread",
      defaultThreadId: "training-thread",
      getThreadHref: expect.any(Function),
      onCreateThread: expect.any(Function),
    }),
  );
  expect(screen.getByRole("link", { name: /Обложка/ })).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Подключить служебный чат" }),
  ).toBeNull();
  window.history.replaceState(
    null,
    "",
    `${path}/employees/employee-1?view=tasks&thread=covers#chat`,
  );
  rerender(
    <EmployeeDetail
      variant={employeeDetailVariant}
      {...props}
      rbacSubjectId="employee-1"
    />,
  );
  expect(mockEmployeeConversation).toHaveBeenLastCalledWith(
    expect.objectContaining({
      defaultThreadId: "training-thread",
      socialModuleThreadId: "covers",
    }),
  );
  const chat = screen
    .getByRole("heading", { name: "Служебный чат" })
    .closest("section")!;
  expect(within(chat).queryByRole("combobox")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Новая тема" }),
  ).not.toBeInTheDocument();
  const { getThreadHref, onCreateThread } =
    mockEmployeeConversation.mock.lastCall![0];
  const href = new URL(getThreadHref("palette"), window.location.href);
  expect(href.pathname).toBe(`${path}/employees/employee-1`);
  expect(href.searchParams.get("view")).toBe("tasks");
  expect(href.searchParams.get("thread")).toBe("palette");
  expect(href.hash).toBe("#chat");
  expect(
    new URL(
      getThreadHref("training-thread"),
      window.location.href,
    ).searchParams.has("thread"),
  ).toBe(false);
  mutateAsync
    .mockClear()
    .mockRejectedValueOnce(new Error("Network unavailable"))
    .mockResolvedValueOnce({
      kind: "create-employee-thread",
      data: {
        id: "employee-1",
        chatId: "chat",
        threadId: "palette",
        profileId: "employee-profile",
      },
    });
  await expect(onCreateThread("Палитра")).rejects.toThrow();
  expect(mutateAsync).toHaveBeenCalledWith({
    id: "owner",
    data: {
      storeId: "store-1",
      subjectId: "employee-1",
      title: "Палитра",
      operationKey: expect.any(String),
    },
  });
  const failedRequest = mutateAsync.mock.lastCall![0];
  await expect(onCreateThread("Палитра")).resolves.toBe("palette");
  expect(mutateAsync).toHaveBeenCalledTimes(2);
  expect(mutateAsync).toHaveBeenLastCalledWith(failedRequest);
  expect(mockPush).not.toHaveBeenCalled();

  subject.ecommerceModuleStoreFindByIdEmployeeFindById.mockReturnValue({
    data: { ...trainedEmployee, canTrain: false },
  } as ReturnType<typeof subject.ecommerceModuleStoreFindByIdEmployeeFindById>);
  rerender(
    <EmployeeDetail
      variant={employeeDetailVariant}
      {...props}
      rbacSubjectId="employee-1"
    />,
  );
  expect(screen.queryByRole("heading", { name: "Служебный чат" })).toBeNull();
  expect(screen.queryByText("История служебного чата")).toBeNull();
  expect(screen.getByRole("link", { name: /Обложка/ })).toBeVisible();
});

it("opens the management product, its editor, linked funnel and its order", () => {
  render(
    <ProductDetail
      variant={productDetailVariant}
      {...props}
      ecommerceModuleProductId="product-1"
    />,
  );

  expect(screen.getByRole("heading", { name: "Обложка" })).toBeInTheDocument();
  expect(screen.getByText("Твёрдая обложка").tagName).toBe("STRONG");
  const offer = screen
    .getByText("COVER-01")
    .closest('[data-relation="stores-to-products"]');
  expect(offer).toHaveAttribute("data-id", "offer-1");
  expect(offer).toHaveAttribute("data-variant", productDetailVariant);
  expect(offer?.closest('[data-model="product"]')).toHaveAttribute(
    "data-id",
    "product-1",
  );
  expect(screen.getByRole("link", { name: /Редактировать/ })).toHaveAttribute(
    "href",
    `${path}/products/product-1/edit`,
  );
  expect(screen.getByRole("link", { name: /order-1/ })).toHaveAttribute(
    "href",
    `${path}/orders/order-1`,
  );
  expect(screen.getByRole("link", { name: "Дизайн обложки" })).toHaveAttribute(
    "href",
    `${path}/crm/funnels/covers`,
  );
  expect(screen.queryByText("Каталог товара")).toBeNull();
});

it("opens all order files from the first row and keeps each task's chat without a duplicate task link", () => {
  const createdAt = "2026-11-21T12:00:00.000Z";
  subject.ecommerceModuleStoreFindByIdOrderFindById.mockReturnValue({
    data: {
      id: "order-1",
      createdAt,
      status: "paid",
      customers: [],
      lines: [],
      comment: null,
      trackingNumber: null,
      resultFiles: Array.from({ length: 6 }, (_, index) => ({
        id: `file-${index}`,
        name: `файл-${index}.pdf`,
        mime: "application/pdf",
        createdAt,
      })),
      tasks: [
        { id: "creative-task", label: "Рекламный креатив" },
        { id: "review-task", label: "Проверка креатива" },
      ],
    },
  } as unknown as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdOrderFindById
  >);
  const orderPage = () => (
    <OrderDetail
      variant={orderDetailVariant}
      {...props}
      ecommerceModuleOrderId="order-1"
    />
  );
  const { rerender } = render(orderPage());

  const files = within(screen.getByRole("region", { name: "Файлы заказа" }));
  const fileNames = () =>
    files
      .getAllByRole("listitem")
      .map((item) => within(item).getByText(/\.pdf$/).textContent);
  expect(fileNames()).toEqual(["файл-0.pdf", "файл-1.pdf", "файл-2.pdf"]);
  fireEvent.click(
    files.getByRole("button", { name: "Показать ещё", expanded: false }),
  );
  expect(fileNames()).toEqual([
    "файл-0.pdf",
    "файл-1.pdf",
    "файл-2.pdf",
    "файл-3.pdf",
    "файл-4.pdf",
    "файл-5.pdf",
  ]);
  fireEvent.click(
    files.getByRole("button", { name: "Свернуть", expanded: true }),
  );
  expect(fileNames()).toEqual(["файл-0.pdf", "файл-1.pdf", "файл-2.pdf"]);
  expect(
    files.getByRole("button", { name: "Показать ещё", expanded: false }),
  ).toBeVisible();

  const tasks = within(screen.getByRole("region", { name: "Задачи заказа" }));
  expect(tasks.getByRole("combobox", { name: "Выбрать задачу" })).toBeVisible();
  expect(
    tasks.queryByRole("link", { name: /Рекламный креатив|Проверка креатива/ }),
  ).toBeNull();
  expect(tasks.getByText("Чат creative-task · заказ order-1")).toBeVisible();
  expect(tasks.queryByText("Чат review-task · заказ order-1")).toBeNull();
  window.history.replaceState(
    {},
    "",
    `${path}/orders/order-1?task=review-task`,
  );
  rerender(orderPage());
  expect(tasks.getByText("Чат review-task · заказ order-1")).toBeVisible();
  expect(tasks.queryByText("Чат creative-task · заказ order-1")).toBeNull();
  expect(
    tasks.queryByRole("link", { name: /Рекламный креатив|Проверка креатива/ }),
  ).toBeNull();
});

it("saves a localized edit against the product and store from the route", () => {
  const mutate = jest.fn();
  subject.ecommerceModuleStoreFindByIdProductFindByIdUpdate.mockReturnValue({
    mutate,
  } as unknown as ReturnType<
    typeof subject.ecommerceModuleStoreFindByIdProductFindByIdUpdate
  >);
  render(
    <ProductEdit
      variant={productEditVariant}
      {...props}
      ecommerceModuleProductId="product-1"
    />,
  );
  const save = screen.getByRole("button", { name: "Сохранить изменения" });
  expect(save).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox", { name: "Краткое описание" }), {
    target: { value: "Новая обложка по фотографии" },
  });
  fireEvent.click(save);

  expect(mutate).toHaveBeenCalledWith(
    {
      id: "owner",
      ecommerceModuleStoreId: "store-1",
      ecommerceModuleProductId: "product-1",
      data: {
        translations: {
          expectedUpdatedAt: managedProduct.product.updatedAt,
          entries: { ru: { shortDescription: "Новая обложка по фотографии" } },
        },
      },
    },
    expect.any(Object),
  );
});

it("keeps the management editor private when a store visitor opens its URL", () => {
  mockAuthenticated = false;
  render(
    <ProductEdit
      variant={productEditVariant}
      {...props}
      ecommerceModuleProductId="product-1"
    />,
  );
  expect(
    subject.ecommerceModuleStoreFindByIdProductFindById,
  ).not.toHaveBeenCalled();
  expect(
    subject.ecommerceModuleStoreFindByIdProductFindByIdUpdate,
  ).not.toHaveBeenCalled();
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("serves the store editor at settings and reserves editing for catalog managers", () => {
  useStoreData({ ...ownerStore, variants: ["crm-manager"] });
  const { unmount } = render(<Settings variant={settingsVariant} {...props} />);

  expect(providerConnections).not.toHaveBeenCalled();
  expect(screen.queryByRole("link", { name: "Операции" })).toBeNull();
  expect(screen.getByRole("alert")).toHaveTextContent(
    "права на управление каталогом",
  );
  unmount();

  useStoreData(ownerStore);
  render(<Settings variant={settingsVariant} {...props} />);
  expect(
    screen.getByRole("form", { name: "Настройки магазина" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Настройки" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(providerConnections).not.toHaveBeenCalled();
});

beforeAll(() => {
  // TipTap measures the selection on focus. jsdom has no layout engine.
  Object.defineProperties(Range.prototype, {
    getClientRects: { value: () => [], configurable: true },
    getBoundingClientRect: { value: () => new DOMRect(), configurable: true },
  });
  HTMLElement.prototype.scrollIntoView = jest.fn();
});
