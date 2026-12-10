/** @jest-environment jsdom */

/**
 * BDD Suite: Framework service prices.
 * Given: the catalog or detail page has selected a retail service offer.
 * When: the slot renders for a guest or a signed-in buyer.
 * Then: the exact offer supplies the wallet tariff or its fixed-price quote.
 */

import { render, screen } from "@testing-library/react";
import type { IComponentProps as ISubjectProps } from "@sps/rbac/models/subject/frontend/component";
import { ServicePrice } from "./index";
import type { IServicePriceProps } from "./interface";

const mockAvailability = jest.fn();
const mockQuoteReader = jest.fn();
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
  Component: (props: { workPriceSlot?: React.ReactNode }) => {
    mockQuoteReader(props);
    return mockQuoteIsMetered ? props.workPriceSlot : <span>1,900 ₽</span>;
  },
}));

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
  mockSubject = undefined;
  const { rerender } = render(
    <ServicePrice
      ecommerceModuleProduct={product}
      ecommerceModuleOffer={offer}
      language="ru"
    />,
  );
  expect(screen.getByRole("status").textContent).toBe("Загружаем тариф…");
  expect(mockAvailability).not.toHaveBeenCalled();

  mockSubject = { id: "guest" };
  rerender(
    <ServicePrice
      ecommerceModuleProduct={product}
      ecommerceModuleOffer={offer}
      language="ru"
    />,
  );

  expect(mockAvailability).toHaveBeenCalledWith({
    id: "guest",
    storeId: "store",
    offerId: "offer",
    productId: "product",
  });
  expect(screen.getByText("Валюта оплаты — USD")).toBeTruthy();
  expect(screen.getByText("custom-text-model")).toBeTruthy();
  expect(
    screen.getByText("Вход (запрос)").nextElementSibling?.textContent,
  ).toBe("16");
  expect(
    screen.getByText("Выход (ответ)").nextElementSibling?.textContent,
  ).toBe("80");
  expect(mockQuoteReader).toHaveBeenCalledWith(
    expect.objectContaining({ offerId: offer.id }),
  );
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
  render(
    <ServicePrice
      ecommerceModuleProduct={product}
      ecommerceModuleOffer={{ ...offer, settings: {} }}
      language="en"
    />,
  );
  expect(mockQuoteReader).toHaveBeenCalledWith(
    expect.objectContaining({
      isServer: false,
      variant: "product-price-default",
      offerId: "offer",
      storeId: "store",
      product,
      readOnly: true,
    }),
  );
  expect(screen.getByText("1,900 ₽")).toBeTruthy();
  expect(mockAvailability).not.toHaveBeenCalled();
});

it("shows guest rates on the detail page and keeps a signed-in buyer's rates beside the booking controls", () => {
  const detail = (
    <ServicePrice
      ecommerceModuleProduct={product}
      ecommerceModuleOffer={offer}
      language="ru"
      tariffInBooking
    />
  );
  const { rerender } = render(detail);
  expect(screen.getByText("Валюта оплаты — USD")).toBeTruthy();
  mockAuthenticated = true;
  rerender(
    <ServicePrice
      ecommerceModuleProduct={product}
      ecommerceModuleOffer={offer}
      language="ru"
      tariffInBooking
    />,
  );
  expect(screen.queryByText("Валюта оплаты — USD")).toBeNull();
});
