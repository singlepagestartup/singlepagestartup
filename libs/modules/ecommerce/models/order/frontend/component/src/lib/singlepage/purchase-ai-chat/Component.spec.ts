import { JSDOM } from "jsdom";
import { within } from "@testing-library/dom";
import { createElement } from "react";
import { renderToPipeableStream, renderToStaticMarkup } from "react-dom/server";
import { PassThrough } from "node:stream";
import type { IPurchaseCharge } from "@sps/ecommerce/models/order/sdk/model";

const mockTotal = jest.fn();
let mockReceipts: { fileStorageModuleFileId: string }[] = [];
jest.mock("server-only", () => ({}));
jest.mock("client-only", () => ({}));
jest.mock("@sps/ecommerce/models/order/sdk/client", () => ({
  Provider: ({ children }: any) => children,
  api: {
    total: (...args: unknown[]) => mockTotal(...args),
    findById: ({ id }: { id: string }) => ({
      data: {
        id,
        receipt: "SPS-2026-1042",
        createdAt: "2026-10-08T12:00:00.000Z",
        type: "history",
        status: "paid",
      },
      isLoading: false,
    }),
  },
}));
jest.mock(
  "@sps/ecommerce/relations/orders-to-file-storage-module-files/frontend/component",
  () => ({
    Component: ({ children }: any) => {
      return children({ data: mockReceipts });
    },
  }),
);
jest.mock("@sps/file-storage/models/file/frontend/component", () => ({
  Component: ({ children }: any) => {
    return children({
      data: [{ id: "receipt-file", file: "/file-storage/static/receipt.pdf" }],
    });
  },
}));
jest.mock("@sps/website-builder/models/feature/frontend/component", () => ({
  Component: () => null,
}));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  NEXT_PUBLIC_API_SERVICE_URL: "http://localhost:4000",
}));
import { Component } from "../../index";
import type { IComponentProps } from "./interface";

function purchaseView(html: string) {
  return within(new JSDOM(html).window.document.body);
}

function renderPurchase(props: Partial<IComponentProps> = {}) {
  return renderToStaticMarkup(
    createElement(Component, {
      language: "en",
      isServer: false,
      variant: "purchase-ai-chat",
      data: {
        id: "order-1",
        receipt: "SPS-2026-1042",
        createdAt: "2026-10-08T12:00:00.000Z",
        type: "history",
        status: "paid",
      } as any,
      ...props,
    }),
  );
}

function purchaseCharge(
  title: string,
  role: IPurchaseCharge["charge"]["role"],
  orderLineId?: string,
  parentLineId: string | null = null,
): IPurchaseCharge {
  return {
    version: 1,
    orderLineId,
    parentLineId,
    currencyId: "rub",
    amount: "100",
    orderAmount: "100",
    purchaseType: "one_off",
    quoteVersion: "quote",
    quoteExpiresAt: "2026-10-08T12:00:00.000Z",
    charge: {
      title,
      offerId: `offer-${title}`,
      productId: `product-${title}`,
      storeId: "store",
      providerStoreId: "store",
      role,
      recurrence: "first",
      quantity: 1,
      stockQuantity: null,
      amount: "100",
      formula: "",
      formulaVersion: "",
      inputs: {},
    },
    destination: {},
  };
}

function renderedChargeRows(html: string) {
  const details = html.match(/<details[\s\S]*?<\/details>/)?.[0] ?? "";
  return Array.from(
    details.matchAll(/<li class="([^"]*)"[^>]*><div><p>(.*?) × 1<\/p>/g),
    ([, className, title]) => ({
      title,
      indented: className.split(" ").includes("ml-4"),
    }),
  );
}

describe("Paid purchase details", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockReceipts = [{ fileStorageModuleFileId: "receipt-file" }];
    const currency = {
      id: "rub",
      slug: "rub",
      title: "Российский Рубль",
      symbol: "₽",
    };
    mockTotal.mockReturnValue({
      data: [
        { total: 100, billingModuleCurrency: currency },
        { total: 30, billingModuleCurrency: currency },
      ],
      isPending: false,
      isError: false,
    });
  });
  it("sums product totals once per currency and displays the order reference and date", () => {
    const rub = { id: "rub", slug: "rub", symbol: "₽" };
    mockTotal.mockReturnValue({
      data: [
        { total: 100, billingModuleCurrency: rub },
        { total: 30, billingModuleCurrency: rub },
        {
          total: 25,
          billingModuleCurrency: { id: "usd", slug: "usd", symbol: "$" },
        },
      ],
      isPending: false,
      isError: false,
    });

    const purchase = purchaseView(renderPurchase());
    expect(purchase.getAllByText(/\b(?:RUB|USD)$/)).toHaveLength(2);
    expect(purchase.getByText("130 RUB")).toBeTruthy();
    expect(purchase.getByText("25 USD")).toBeTruthy();
    expect(purchase.getByText("SPS-2026-1042 · 2026-10-08")).toBeTruthy();
  });
  it("keeps public receipt storage out of customer purchase rows", () => {
    const purchase = purchaseView(renderPurchase());

    expect(purchase.getByText("SPS-2026-1042 · 2026-10-08")).toBeTruthy();
    expect(purchase.queryAllByRole("link")).toHaveLength(0);
    expect(purchase.queryByText(/\/public\/file-storage\//)).toBeNull();
  });
  it("does not invent a downloadable receipt when no receipt file exists", () => {
    const purchase = purchaseView(
      renderPurchase({
        language: "ru",
        dataSource: "props",
        purchaseDetails: { totals: [], receipts: [] },
      }),
    );

    expect(purchase.getByText("SPS-2026-1042 · 2026-10-08")).toBeTruthy();
    expect(purchase.queryByText(/чек|receipt/i)).toBeNull();
    expect(purchase.queryByRole("button", { name: /чек|receipt/i })).toBeNull();
    expect(purchase.queryAllByRole("link")).toHaveLength(0);
  });
  it.each(["ru", "en"])(
    "links the saved product title to its current %s page",
    (language) => {
      const html = renderToStaticMarkup(
        createElement(Component, {
          isServer: false,
          variant: "purchase-ai-chat",
          dataSource: "props",
          language,
          data: {
            id: "purchase",
            status: "paid",
            createdAt: "2026-11-17",
          } as any,
          purchaseDetails: {
            totals: [],
            receipts: [],
            primaryProductSlug: "birch-chair",
            charges: [
              {
                charge: { role: "delivery", title: "Доставка" },
                destination: {},
              },
              {
                charge: { role: "product", title: "Стул «Берёза»" },
                destination: {},
              },
            ] as any,
          },
        }),
      );
      const purchase = purchaseView(html);
      expect(
        purchase
          .getByRole("link", { name: "Стул «Берёза»" })
          .getAttribute("href"),
      ).toBe(`/${language}/ecommerce/products/birch-chair`);
    },
  );
  it("lists each product before its own services even when two lines share an offer", () => {
    const html = renderPurchase({
      dataSource: "props",
      language: "ru",
      purchaseDetails: {
        primaryProductSlug: "birch-chair",
        totals: [],
        receipts: [],
        charges: [
          purchaseCharge("Сборка стула", "add-on", "assembly", "chair"),
          purchaseCharge(
            "Доставка второго стула",
            "delivery",
            "second-delivery",
            "second-chair",
          ),
          purchaseCharge("Стул Берёза", "product", "chair"),
          purchaseCharge("Стул Берёза", "product", "second-chair"),
          purchaseCharge(
            "Доставка мастерской",
            "delivery",
            "chair-delivery",
            "chair",
          ),
          purchaseCharge("Отдельная услуга", "add-on", "standalone"),
          purchaseCharge(
            "Услуга из старого заказа",
            "add-on",
            "orphan",
            "missing",
          ),
        ],
      },
    });

    const purchase = purchaseView(html);
    expect(
      purchase.getByRole("link", { name: "Стул Берёза" }).getAttribute("href"),
    ).toBe("/ru/ecommerce/products/birch-chair");
    expect(
      purchase
        .getAllByText(/ × \d+$/)
        .map((charge: HTMLElement) => charge.textContent),
    ).toEqual([
      "Стул Берёза × 1",
      "Сборка стула × 1",
      "Доставка мастерской × 1",
      "Стул Берёза × 1",
      "Доставка второго стула × 1",
      "Отдельная услуга × 1",
      "Услуга из старого заказа × 1",
    ]);
  });
  it("puts the product first when legacy charges have no line IDs", () => {
    const html = renderPurchase({
      dataSource: "props",
      language: "ru",
      purchaseDetails: {
        totals: [],
        receipts: [],
        charges: [
          purchaseCharge("Сборка стула", "add-on"),
          purchaseCharge("Стул Берёза", "product"),
          purchaseCharge("Доставка мастерской", "delivery"),
        ],
      },
    });

    const purchase = purchaseView(html);
    expect(
      purchase
        .getAllByText(/ × \d+$/)
        .map((charge: HTMLElement) => charge.textContent),
    ).toEqual([
      "Стул Берёза × 1",
      "Сборка стула × 1",
      "Доставка мастерской × 1",
    ]);
  });
  it("renders the period and the next payment supplied by the buyer's Subject", () => {
    const html = renderToStaticMarkup(
      createElement(Component, {
        isServer: false,
        variant: "purchase-ai-chat",
        dataSource: "props",
        language: "ru",
        data: {
          id: "current",
          status: "delivering",
          createdAt: "2026-10-01",
          subscriptionPeriodStartsAt: "2026-10-01",
          subscriptionPeriodEndsAt: "2026-11-01",
        } as any,
        purchaseDetails: {
          totals: [],
          receipts: [],
          invoiceShares: [
            {
              invoiceId: "october",
              invoiceAmount: 100,
              amount: 100,
              currencyId: "rub",
              orderIds: ["current"],
              showSharedTotal: false,
              status: "paid",
            },
          ],
          nextPeriod: {
            orderId: "next",
            status: "paying",
            startsAt: "2026-11-01",
            endsAt: "2026-12-01",
            paymentUrl: "https://checkout.example/next",
            totals: [],
            requiresConfirmation: false,
          },
        },
      }),
    );
    const purchase = purchaseView(html);
    expect(
      purchase.getByText(/Период подписки.*1 окт\..*1 нояб\..*2026/),
    ).toBeTruthy();
    expect(purchase.getByText("Счёт october · Оплачен")).toBeTruthy();
    expect(
      purchase.getByText(/Следующий период.*1 нояб\..*1 дек\..*2026/),
    ).toBeTruthy();
    expect(purchase.getByText("Сумма недоступна")).toBeTruthy();
    const nextPayment = purchase.getByRole("link", {
      name: "Оплатить следующий период",
    });
    expect(nextPayment.getAttribute("href")).toBe(
      "https://checkout.example/next",
    );
    expect(purchase.getAllByRole("link")).toEqual([nextPayment]);

    const withoutPeriod = purchaseView(
      renderPurchase({
        dataSource: "props",
        language: "ru",
        data: {
          id: "current",
          status: "delivering",
          createdAt: "2026-10-01",
        } as any,
        purchaseDetails: { totals: [], receipts: [] },
      }),
    );
    expect(withoutPeriod.queryByText(/Период подписки/)).toBeNull();
    expect(withoutPeriod.queryByText(/Следующий период/)).toBeNull();
    expect(
      withoutPeriod.queryByRole("link", { name: "Оплатить следующий период" }),
    ).toBeNull();
    expect(withoutPeriod.queryByText(/RUB$|USD$/)).toBeNull();
    expect(withoutPeriod.queryByRole("link", { name: /чек/i })).toBeNull();
  });
  it.each([
    ["paying", "Ожидает оплаты", true, false],
    ["paid", "Оплачено", false, false],
    ["requested_cancelation", "Запрошена отмена", false, true],
  ] as const)(
    "shows the actions and badge for %s",
    (status, label, canPay, hasReceipt) => {
      const html = renderPurchase({
        language: "ru",
        dataSource: "props",
        data: { id: "order", createdAt: "2026-11-16", status } as any,
        purchaseDetails: {
          totals: [],
          receipts: hasReceipt
            ? [{ file: "/public/file-storage/static/receipt.png" } as any]
            : [],
          paymentUrl: "https://checkout.example/session",
        },
      });
      const purchase = purchaseView(html);
      expect(purchase.getByText(label)).toBeTruthy();
      const paymentLink = purchase.queryByRole("link", {
        name: "Перейти к оплате",
      });
      expect(paymentLink?.getAttribute("href") ?? null).toBe(
        canPay ? "https://checkout.example/session" : null,
      );
      expect(Boolean(purchase.queryByText("Перейти к оплате"))).toBe(canPay);
      expect(purchase.queryByText(/Чек/)).toBeNull();
      expect(purchase.queryAllByRole("link")).toHaveLength(canPay ? 1 : 0);
    },
  );
  it("omits both actions for a pending order with no open invoice and an empty receipt path", () => {
    const html = renderPurchase({
      dataSource: "props",
      data: { id: "order", createdAt: "2026-11-16", status: "paying" } as any,
      purchaseDetails: { totals: [], receipts: [{ file: "   " } as any] },
    });
    const purchase = purchaseView(html);
    expect(purchase.getByText("Awaiting payment")).toBeTruthy();
    expect(purchase.queryAllByRole("link")).toHaveLength(0);
    expect(purchase.queryByText("Continue to payment")).toBeNull();
    expect(purchase.queryByText(/Receipt/)).toBeNull();
  });
  it.each([
    ["ru", "Сумма недоступна", "Оплачено"],
    ["en", "Total unavailable", "Paid"],
  ])(
    "keeps total failures local to the %s purchase details",
    (language, label, status) => {
      mockTotal.mockReturnValue({ isPending: false, isError: true });
      const purchase = purchaseView(renderPurchase({ language }));
      const row = within(purchase.getByRole("listitem"));
      expect(row.getByText(label)).toBeTruthy();
      expect(row.getByText("SPS-2026-1042 · 2026-10-08")).toBeTruthy();
      expect(row.getByText(status)).toBeTruthy();
    },
  );
  it("renders parent-owned purchase details without generic totals or receipts", () => {
    const html = renderPurchase({
      dataSource: "props",
      data: {
        id: "owned-order",
        createdAt: "2026-10-16",
        status: "paid",
      } as any,
      purchaseDetails: {
        totals: [
          {
            total: 0,
            billingModuleCurrency: {
              id: "usd",
              slug: "usd",
              symbol: "$",
            } as any,
          },
        ],
        receipts: [
          { id: "owned-file", file: "/file-storage/static/owned.pdf" } as any,
        ],
      },
    });
    const purchase = purchaseView(html);
    expect(purchase.getByText("0 USD")).toBeTruthy();
    expect(purchase.queryByText(/RUB$/)).toBeNull();
    expect(purchase.getByText("owned-order · 2026-10-16")).toBeTruthy();
    expect(purchase.getByText("Paid")).toBeTruthy();
    expect(purchase.queryAllByRole("link")).toHaveLength(0);
    expect(purchase.queryByRole("button", { name: /receipt/i })).toBeNull();
    expect(
      purchase.queryByText(/receipt|\/public\/file-storage\//i),
    ).toBeNull();
  });
  it.each([
    ["ru", "Срок истёк"],
    ["en", "Expired"],
  ])(
    "shows an expired subscription in %s without exposing the public receipt",
    (language, label) => {
      const html = renderPurchase({
        language,
        dataSource: "props",
        data: {
          id: "expired-order",
          receipt: "SPS-EXPIRED",
          createdAt: "2026-10-08T12:00:00.000Z",
          status: "expired",
        } as any,
        purchaseDetails: {
          totals: [
            {
              total: 42,
              billingModuleCurrency: {
                id: "usd",
                slug: "usd",
                symbol: "$",
              } as any,
            },
          ],
          receipts: [
            {
              id: "receipt-file",
              file: "/file-storage/static/expired.pdf",
            } as any,
          ],
        },
      });
      const purchase = purchaseView(html);
      expect(purchase.getByText(label)).toBeTruthy();
      expect(purchase.getByText("SPS-EXPIRED · 2026-10-08")).toBeTruthy();
      expect(purchase.getByText("42 USD")).toBeTruthy();
      expect(purchase.queryByText(/RUB$/)).toBeNull();
      expect(purchase.queryAllByRole("link", { hidden: true })).toHaveLength(0);
      expect(purchase.queryAllByRole("button")).toHaveLength(0);
      expect(purchase.queryByText(/receipt|чек|expired\.pdf/i)).toBeNull();
    },
  );
  it.each([
    ["paying", "Ожидает оплаты", "Awaiting payment"],
    ["failed", "Ошибка оплаты", "Payment failed"],
    ["canceled", "Отменён", "Canceled"],
    ["canceling", "Отменяется", "Canceling"],
    ["requested_cancelation", "Запрошена отмена", "Cancellation requested"],
    ["approving", "На подтверждении", "Awaiting approval"],
  ])(
    "renders the real %s status and parent-owned action and confirmation slots",
    (status, russianLabel, englishLabel) => {
      for (const [language, label, paid, unavailableTotal] of [
        ["ru", russianLabel, "Оплачено", "Сумма недоступна"],
        ["en", englishLabel, "Paid", "Total unavailable"],
      ]) {
        const html = renderPurchase({
          language,
          dataSource: "props",
          data: {
            id: "historical-order",
            createdAt: "2026-11-16",
            status,
          } as any,
          actions: createElement("button", { type: "button" }, "Repeat order"),
          footer: createElement("p", null, "Replace cart contents?"),
          purchaseDetails: { totals: [], receipts: [] },
        });
        const purchase = purchaseView(html);
        const row = within(purchase.getByRole("listitem"));
        expect(row.getByText(label)).toBeTruthy();
        expect(row.queryByText(paid)).toBeNull();
        expect(row.getByRole("button", { name: "Repeat order" })).toBeTruthy();
        expect(row.getByText("Replace cart contents?")).toBeTruthy();
        expect(row.getByText(unavailableTotal)).toBeTruthy();
        expect(row.queryByText(/RUB$/)).toBeNull();
        expect(row.queryAllByRole("link", { hidden: true })).toHaveLength(0);
        expect(row.queryAllByRole("button")).toHaveLength(1);
        expect(row.queryByText(/receipt|чек/i)).toBeNull();
      }
    },
  );
  it("loads totals through the server SDK before rendering a server purchase", async () => {
    const options = { headers: { "Cache-Control": "no-store" } };
    const mockFetch = jest
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (url, init) => {
        const path = new URL(String(url)).pathname;
        if (path === "/api/ecommerce/orders/server-order") {
          return Response.json({
            data: {
              id: "server-order",
              receipt: "SPS-SERVER",
              createdAt: "2026-10-08T12:00:00.000Z",
              type: "history",
              status: "paid",
            },
          });
        }
        if (
          path === "/api/ecommerce/orders/server-order/total" &&
          new Headers(init?.headers).get("Cache-Control") === "no-store"
        ) {
          return Response.json({
            data: [
              {
                total: 42,
                billingModuleCurrency: { id: "usd", slug: "usd", symbol: "$" },
              },
            ],
          });
        }
        throw new Error(`Unexpected request: ${url}`);
      });
    try {
      const html = await new Promise<string>((resolve, reject) => {
        const output = new PassThrough();
        let markup = "";
        output.on("data", (chunk) => {
          markup += chunk.toString();
        });
        output.on("end", () => resolve(markup));
        output.on("error", reject);
        const stream = renderToPipeableStream(
          createElement(Component, {
            language: "en",
            isServer: true,
            variant: "purchase-ai-chat",
            data: { id: "server-order" } as IComponentProps["data"],
            apiProps: { options },
          }),
          { onAllReady: () => stream.pipe(output), onError: reject },
        );
      });
      const purchase = purchaseView(html);
      const row = within(purchase.getByRole("listitem"));
      expect(row.getByText("42 USD")).toBeTruthy();
      expect(row.getByText("SPS-SERVER · 2026-10-08")).toBeTruthy();
    } finally {
      mockFetch.mockRestore();
    }
  });
});
