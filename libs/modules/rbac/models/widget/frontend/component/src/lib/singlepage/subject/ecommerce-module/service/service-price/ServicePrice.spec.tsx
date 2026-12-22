/** @jest-environment jsdom */

/**
 * BDD Suite: Framework service prices.
 * Given: the catalog or detail page has selected a retail service offer.
 * When: the slot renders for a guest or a signed-in buyer.
 * Then: the exact offer supplies the wallet tariff or its fixed-price quote.
 */

import { render, screen } from "@testing-library/react";
import type { IComponentProps as IStoreProps } from "@sps/ecommerce/models/store/frontend/component";
import type { IComponentProps as ISubjectProps } from "@sps/rbac/models/subject/frontend/component";
import { ServicePrice } from "./index";
import type { IServicePriceProps } from "./interface";

const mockAvailability = jest.fn();
const mockFindOffers = jest.fn();
const mockQuote = jest.fn();
const mockCurrency = jest.fn();
const mockStore = jest.fn();
let mockQuoteIsMetered = true;
let mockAuthenticated = false;
let mockSubject: { id: string } | undefined;

jest.mock("@sps/rbac/models/subject/sdk/client", () => ({
  api: {
    customerWorkAvailability: (...args: unknown[]) => mockAvailability(...args),
  },
}));

jest.mock("@sps/rbac/models/subject/frontend/component", () => ({
  WorkTokenTariff: jest.requireActual(
    "../../../../../../../../../../subject/frontend/component/src/lib/singlepage/ecommerce-module/order/create-default/customer-work/WorkTokenTariff",
  ).WorkTokenTariff,
  Component: (
    props: Extract<ISubjectProps, { variant: "authentication-me-default" }>,
  ) =>
    mockSubject
      ? props.children?.({
          data: mockSubject as never,
          authenticated: mockAuthenticated,
        })
      : props.skeleton,
}));

jest.mock("@sps/website-builder/models/widget/frontend/component", () => ({
  ServicePaymentTiming: () => null,
}));

jest.mock("@sps/ecommerce/models/store/frontend/component", () => ({
  Component: (props: IStoreProps) => {
    if (props.variant !== "product-price-default" || props.isServer)
      return null;
    if (mockQuoteIsMetered) return props.workPriceSlot;
    const { Component: StorePriceReader } = jest.requireActual(
      "../../../../../../../../../../../../ecommerce/models/store/frontend/component/src/lib/singlepage/product-price-default/client",
    );
    return <StorePriceReader {...props} />;
  },
}));

jest.mock("@sps/ecommerce/relations/stores-to-products/sdk/client", () => ({
  api: {
    find: (props: unknown) => mockFindOffers(props),
    quote: (props: unknown) => mockQuote(props),
  },
}));
jest.mock("@sps/billing/models/currency/sdk/client", () => ({
  api: { findById: (props: unknown) => mockCurrency(props) },
}));
jest.mock("@sps/ecommerce/models/store/sdk/client", () => ({
  api: { findById: (props: unknown) => mockStore(props) },
}));
jest.mock("@sps/ecommerce/models/product/frontend/component", () =>
  jest.requireActual(
    "../../../../../../../../../../../../ecommerce/models/product/frontend/component/src/lib/singlepage/price-default/Component",
  ),
);
jest.mock(
  "../../../../../../../../../../../../ecommerce/models/product/frontend/component/src/lib/singlepage/price-default/Attributes",
  () => ({ Component: () => null }),
);

const product = {
  id: "product",
} as IServicePriceProps["ecommerceModuleProduct"];
const offer = {
  id: "offer",
  storeId: "store",
  settings: { standalone: true },
} as IServicePriceProps["ecommerceModuleOffer"];
const tariff = {
  currency: { slug: "usd", symbol: "$" },
  rates: [
    {
      model: "custom-text-model",
      capability: "text",
      input: "0.000016",
      output: "0.00008",
    },
  ],
};

beforeEach(() => {
  jest.clearAllMocks();
  mockQuoteIsMetered = true;
  mockAuthenticated = false;
  mockSubject = { id: "guest" };
  mockAvailability.mockReturnValue({ data: { workTariff: tariff } });
});

it("reads localized wallet rates for the exact selected offer after guest bootstrap", () => {
  mockAvailability.mockImplementation(
    ({ id, storeId, offerId, productId }) => ({
      data:
        id === "guest" &&
        storeId === offer.storeId &&
        offerId === offer.id &&
        productId === product.id
          ? { workTariff: tariff }
          : undefined,
    }),
  );
  mockSubject = undefined;
  const { rerender } = render(
    <ServicePrice
      ecommerceModuleProduct={product}
      ecommerceModuleOffer={offer}
      language="ru"
    />,
  );
  expect(screen.getByRole("status").textContent).toBe("Загружаем тариф…");
  expect(screen.queryByText("custom-text-model")).toBeNull();

  mockSubject = { id: "guest" };
  rerender(
    <ServicePrice
      ecommerceModuleProduct={product}
      ecommerceModuleOffer={offer}
      language="ru"
    />,
  );

  expect(screen.getByText("Валюта оплаты — USD")).toBeTruthy();
  expect(screen.getByText("custom-text-model")).toBeTruthy();
  expect(
    screen.getByText("Вход (запрос)").nextElementSibling?.textContent,
  ).toBe("16");
  expect(
    screen.getByText("Выход (ответ)").nextElementSibling?.textContent,
  ).toBe("80");
});

it("shows an unavailable tariff when the offer has no published rate or access is denied", () => {
  mockAvailability.mockReturnValueOnce({ data: undefined, isPending: false });
  const { rerender } = render(
    <ServicePrice
      ecommerceModuleProduct={product}
      ecommerceModuleOffer={offer}
      language="en"
    />,
  );
  expect(screen.getByRole("status").textContent).toBe(
    "The rate is currently unavailable.",
  );

  mockAvailability.mockReturnValueOnce({
    data: { workTariff: tariff },
    error: { status: 403 },
  });
  rerender(
    <ServicePrice
      ecommerceModuleProduct={product}
      ecommerceModuleOffer={offer}
      language="en"
    />,
  );
  expect(screen.getByRole("status").textContent).toBe(
    "The rate is currently unavailable.",
  );
  expect(screen.queryByText("0.000016")).toBeNull();
});

it("delegates fixed prices to the existing public offer quote reader", () => {
  mockQuoteIsMetered = false;
  const fixedOffer = {
    ...offer,
    productId: product.id,
    variant: "default",
    createdAt: "2026-01-02T00:00:00Z",
  };
  mockFindOffers.mockReturnValue({
    data: [
      { ...fixedOffer, id: "earlier-offer", createdAt: "2026-01-01T00:00:00Z" },
      fixedOffer,
    ],
  });
  mockQuote.mockImplementation(({ data }) => ({
    data:
      data.offerId === fixedOffer.id
        ? {
            offerId: fixedOffer.id,
            productId: product.id,
            quantity: 1,
            currencyId: "rub",
            currencyIds: ["rub"],
            workMetered: false,
            charges: [{ role: "product", amount: "1900.00" }],
            issues: [],
          }
        : undefined,
  }));
  mockCurrency.mockReturnValue({ data: { id: "rub", symbol: "₽" } });
  mockStore.mockReturnValue({
    data: { id: offer.storeId, title: { en: "Service shop" } },
  });
  render(
    <ServicePrice
      ecommerceModuleProduct={{ ...product, kind: "service" }}
      ecommerceModuleOffer={offer}
      language="en"
    />,
  );
  expect(screen.getByText("1,900 ₽")).toBeTruthy();
  expect(screen.getByText("Service shop")).toBeTruthy();
  expect(mockAvailability).not.toHaveBeenCalled();
});

it.each([false, true])(
  "hides the price panel's tariff when booking displays it (authenticated=%s)",
  (authenticated) => {
    mockAuthenticated = authenticated;
    mockSubject = { id: authenticated ? "buyer" : "guest" };
    const price = (tariffInBooking: boolean) => (
      <ServicePrice
        ecommerceModuleProduct={product}
        ecommerceModuleOffer={offer}
        language="ru"
        tariffInBooking={tariffInBooking}
      />
    );
    const { rerender } = render(price(false));
    expect(screen.getByText("Валюта оплаты — USD")).toBeTruthy();
    expect(screen.getByText("custom-text-model")).toBeTruthy();
    rerender(price(true));
    expect(screen.queryByText("Валюта оплаты — USD")).toBeNull();
    expect(screen.queryByText("custom-text-model")).toBeNull();
    rerender(price(false));
    expect(screen.getByText("Валюта оплаты — USD")).toBeTruthy();
  },
);
