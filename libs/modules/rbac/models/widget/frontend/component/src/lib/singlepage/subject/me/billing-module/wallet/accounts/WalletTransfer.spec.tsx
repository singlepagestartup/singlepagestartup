/** @jest-environment jsdom */
import "@testing-library/jest-dom";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@sps/rbac/models/subject/sdk/client";
import { clientHost, route } from "@sps/rbac/models/subject/sdk/model";
import { WalletHeading } from "./WalletHeader";
import { WalletBalance } from "./WalletBalance";
import { WalletPlans } from "./WalletPlans";
import { WalletOperation } from "./WalletOperation";

jest.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
jest.mock("server-only", () => ({}), { virtual: true });

const id = crypto.randomUUID();
const walletId = crypto.randomUUID();
const recipient = crypto.randomUUID();
const currencyId = crypto.randomUUID();
const rubId = crypto.randomUUID();
const rubOfferId = crypto.randomUUID();
const bankId = crypto.randomUUID();
const offerId = crypto.randomUUID();
const storeId = crypto.randomUUID();
const quoteId = crypto.randomUUID();
const versionId = crypto.randomUUID();
const address = () =>
  screen.getByRole("textbox", { name: "ID счёта получателя" });
const amount = () => screen.getByRole("textbox", { name: /Сумма перевода/ });
const proceed = () => screen.getByRole("button", { name: "Продолжить" });
const change = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } });

beforeAll(() => {
  global.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
  queryClient.clear();
  jest.restoreAllMocks();
});

function openTransfer(
  company = false,
  withFee = false,
  expired = false,
  secondCurrency?: "with-offer" | "no-offer",
  planning = false,
) {
  const account =
    route +
    "/" +
    id +
    (company ? "/ecommerce-module/stores/" + storeId : "") +
    "/billing-module/wallets/" +
    walletId;
  const checks: string[] = [];
  const quotes: unknown[] = [];
  const confirmed: unknown[] = [];
  const plans: unknown[] = [];
  const planId = crypto.randomUUID();
  const json = (data: unknown) => new Response(JSON.stringify({ data }));
  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const target = new URL(String(input));
    if (target.origin !== new URL(clientHost).origin)
      throw Error("Unexpected host");
    if (target.pathname === route + "/" + id + "/billing-module/transactions") {
      if (
        init?.method === "GET" &&
        target.searchParams.get("state") === "planned" &&
        target.searchParams.get("senderWalletId") === walletId
      )
        return json({ items: plans, count: plans.length, totals: [] });
      if (init?.method === "POST") {
        const plan = JSON.parse(String(init.body));
        plans.push({
          ...plan,
          id: planId,
          remaining: plan.amount,
        });
        return json({ transactionId: planId });
      }
    }
    if (
      init?.method === "GET" &&
      target.pathname.startsWith(account + "/transfer-recipients/") &&
      target.searchParams.has("currencyId")
    ) {
      checks.push(target.searchParams.get("currencyId")!);
      return json({
        bankId: target.pathname.endsWith("/" + recipient) ? bankId : null,
      });
    }
    if (
      init?.method === "POST" &&
      target.pathname === account + "/transfers/quote"
    ) {
      const request = JSON.parse(String(init.body));
      quotes.push(request);
      const { currencyId, offerId } = request;
      const credit = request.mode === "credit" ? request.quantity : "50";
      return json({
        id: quoteId,
        storeId: bankId,
        offerId,
        versionId,
        expiresAt: new Date(
          Date.now() + (expired ? -1000 : 30000),
        ).toISOString(),
        debit: { currencyId, amount: withFee ? "51" : credit },
        credit: { currencyId, amount: credit },
        fees: withFee ? [{ amount: "1", currencyId, payer: "sender" }] : [],
      });
    }
    if (
      init?.method === "POST" &&
      target.pathname === account + "/transfers/confirm"
    ) {
      confirmed.push(JSON.parse(String(init.body)));
      if (withFee && confirmed.length === 1) throw Error("Response lost");
      return json({ receiptId: "paid" });
    }
    throw Error("Unexpected request " + target.pathname);
  });
  const View = planning ? WalletPlans : WalletOperation;
  render(
    <QueryClientProvider client={queryClient}>
      <View
        language="ru"
        subjectId={id}
        kind="transfer"
        currencyId={currencyId}
        wallet={{
          id: walletId,
          storeId: company ? storeId : undefined,
          title: "Счёт",
          primary: false,
          bank: { id: bankId, title: "Банк отправителя" },
          currencyIds: secondCurrency ? [currencyId, rubId] : [currencyId],
          balances: [
            {
              currencyId,
              ...(company ? { roles: ["revenue"] } : {}),
              total: "80",
              held: "10",
              available: "70",
            },
            ...(secondCurrency
              ? [
                  {
                    currencyId: rubId,
                    ...(company ? { roles: ["revenue"] } : {}),
                    total: "920",
                    held: "8",
                    available: "912",
                  },
                ]
              : []),
          ],
        }}
        currencies={[
          { id: currencyId, code: "USD", title: "Dollar", precision: 2 },
          { id: rubId, code: "RUB", title: "Ruble", precision: 2 },
        ]}

        offers={[
          {
            id: offerId,
            storeId: bankId,
            storeTitle: "Банк отправителя",
            versionId,
            baseCurrencyId: currencyId,
            quoteCurrencyId: currencyId,
            ask: null,
            bid: null,
            fees: withFee
              ? [
                  {
                    kind: "fixed",
                    basis: "source",
                    payer: "sender",
                    value: "1",
                    refundable: false,
                  },
                ]
              : [],
          },
          ...(secondCurrency === "with-offer"
            ? [
                {
                  id: rubOfferId,
                  storeId: bankId,
                  storeTitle: "Банк отправителя",
                  versionId,
                  baseCurrencyId: rubId,
                  quoteCurrencyId: rubId,
                  ask: null,
                  bid: null,
                  fees: [],
                },
              ]
            : []),
        ]}
        onSuccess={jest.fn()}
        onReceipt={jest.fn()}
      />
    </QueryClientProvider>,
  );
  return { quotes, confirmed, checks, plans, planId };
}

it("checks the recipient before requesting a quote and waits for explicit confirmation", async () => {
  const { quotes, confirmed } = openTransfer();
  expect(screen.queryByRole("combobox")).toBeNull();
  expect(screen.getByText("70 USD")).toBeVisible();
  expect(screen.queryByRole("link", { name: "Добавить валюту" })).toBeNull();
  change(address(), "  " + recipient.toUpperCase() + " ");
  expect(
    await screen.findByText(/Банк получателя.*Банк отправителя/),
  ).toBeVisible();
  expect(quotes).toEqual([]);
  change(amount(), "50,00");
  fireEvent.click(proceed());
  const confirm = await screen.findByRole("button", {
    name: "Подтвердить перевод",
  });
  expect(quotes).toEqual([
    expect.objectContaining({
      recipientWalletId: recipient,
      offerId,
      currencyId,
      quantity: "50.00",
      mode: "credit",
    }),
  ]);
  expect(screen.getByText(recipient)).toBeVisible();
  expect(screen.getByText("Без комиссии")).toBeVisible();
  expect(confirmed).toEqual([]);
  fireEvent.click(confirm);
  expect(
    await screen.findByRole("heading", { name: "Перевод выполнен" }),
  ).toBeVisible();
  expect(confirmed).toEqual([{ quoteId, operationKey: expect.any(String) }]);
});

function chooseCurrency(code: string) {
  HTMLElement.prototype.scrollIntoView = jest.fn();
  const selector = screen.getByRole("combobox", { name: "Валюта перевода" });
  fireEvent.keyDown(selector, { key: "ArrowDown" });
  fireEvent.click(screen.getByRole("option", { name: code }));
}

it("rechecks the same recipient and requests a quote in the newly selected currency only", async () => {
  const { quotes, checks, confirmed } = openTransfer(
    false,
    false,
    false,
    "with-offer",
  );
  change(address(), recipient);
  change(amount(), "15");
  await waitFor(() => expect(proceed()).toBeEnabled());
  chooseCurrency("RUB");
  expect(screen.getByText("912 RUB")).toBeVisible();
  expect(address()).toHaveValue(recipient);
  expect(amount()).toHaveValue("");
  expect(proceed()).toBeDisabled();
  change(amount(), "50");
  await waitFor(() => expect(proceed()).toBeEnabled());
  expect(checks).toEqual([currencyId, rubId]);
  fireEvent.click(proceed());
  await screen.findByRole("button", { name: "Подтвердить перевод" });
  expect(quotes).toEqual([
    expect.objectContaining({
      recipientWalletId: recipient,
      offerId: rubOfferId,
      currencyId: rubId,
      targetCurrencyId: rubId,
      quantity: "50",
    }),
  ]);
  expect(confirmed).toEqual([]);
});

it("keeps the company currency selector usable when the bank has no transfer offer", async () => {
  openTransfer(true, false, false, "no-offer");
  chooseCurrency("RUB");
  expect(screen.getByRole("status")).toHaveTextContent(/нет тарифа/);
  expect(proceed()).toBeDisabled();
  chooseCurrency("USD");
  expect(screen.getByText("70 USD")).toBeVisible();
  expect(screen.queryByText(/нет тарифа/)).toBeNull();
});

it("blocks the source address, an incompatible recipient and amounts over the available balance", async () => {
  const { quotes } = openTransfer();
  change(amount(), "10");
  change(address(), walletId);
  expect(proceed()).toBeDisabled();
  change(address(), crypto.randomUUID());
  expect(await screen.findByText(/недоступен для перевода/)).toBeVisible();
  expect(proceed()).toBeDisabled();
  change(address(), recipient);
  await screen.findByText(/Банк получателя.*Банк отправителя/);
  change(amount(), "70.01");
  expect(proceed()).toBeDisabled();
  change(amount(), "12.345");
  expect(proceed()).toBeDisabled();
  change(amount(), "12");
  expect(proceed()).toBeEnabled();
  change(address(), "");
  expect(proceed()).toBeDisabled();
  expect(screen.queryByText(/Банк получателя.*Банк отправителя/)).toBeNull();
  expect(quotes).toEqual([]);
});

it("shows the fee for a company sender and reuses the accepted terms if the response is lost", async () => {
  const { confirmed } = openTransfer(true, true);
  change(address(), recipient);
  change(screen.getByRole("textbox", { name: /Получатель получит/ }), "50");
  await waitFor(() => expect(proceed()).toBeEnabled());
  fireEvent.click(proceed());
  const button = await screen.findByRole("button", {
    name: "Подтвердить перевод",
  });
  expect(screen.getByText("51 USD")).toBeVisible();
  expect(screen.getByText("50 USD")).toBeVisible();
  expect(screen.getByText("1 USD")).toBeVisible();
  fireEvent.click(button);
  fireEvent.click(
    await screen.findByRole("button", { name: "Повторить подтверждение" }),
  );
  expect(
    await screen.findByRole("heading", { name: "Перевод выполнен" }),
  ).toBeVisible();
  expect(
    screen.getByRole("table", { name: "Детали операции" }),
  ).toHaveTextContent(recipient);
  expect(
    screen.getByRole("rowheader", { name: "Комиссия" }).closest("tr"),
  ).toHaveTextContent("1 USD");
  expect(screen.getByText("paid")).toBeVisible();
  expect(confirmed).toEqual([
    { quoteId, operationKey: expect.any(String) },
    confirmed[0],
  ]);
});

it("lets the sender fix the total debit and edit the terms without sending", async () => {
  const { quotes, confirmed } = openTransfer(false, true);
  change(address(), recipient);
  fireEvent.click(
    screen.getByRole("button", { name: "Указать сумму списания" }),
  );
  change(screen.getByRole("textbox", { name: /Со счёта спишется/ }), "51");
  await waitFor(() => expect(proceed()).toBeEnabled());
  fireEvent.click(proceed());
  fireEvent.click(await screen.findByRole("button", { name: "Изменить" }));
  expect(quotes).toEqual([
    expect.objectContaining({ quantity: "51", mode: "debit" }),
  ]);
  expect(address()).toHaveValue(recipient);
  expect(confirmed).toEqual([]);
});

it("requires a fresh quote if the transfer expires before confirmation", async () => {
  const { confirmed } = openTransfer(false, false, true);
  change(address(), recipient);
  change(amount(), "50");
  await waitFor(() => expect(proceed()).toBeEnabled());
  fireEvent.click(proceed());
  expect(
    await screen.findByRole("button", { name: "Подтвердить перевод" }),
  ).toBeDisabled();
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Обновите условия перевода",
  );
  expect(confirmed).toEqual([]);
});

it.each([true, false])(
  "makes the settlement ID available even without a servicing link (clipboard %s)",
  async (supported) => {
    const descriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    const writeText = jest.fn(async () => {
      if (!supported) throw new Error("Permission denied");
    });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    try {
      const balance = { currencyId, total: "0", held: "0", available: "0" };
      const account = {
        id: recipient,
        storeId,
        title: "Расчётный счёт",
        primary: false,
        bank: null,
        currencyIds: [currencyId],
        balances: [balance],
      };
      render(
        <>
          <WalletHeading language="ru" wallet={account} />
          <WalletBalance
            language="ru"
            wallet={account}
            currencies={[
              { id: currencyId, code: "USD", title: "Dollar", precision: 2 },
            ]}
            balance={balance}
            onCurrencyChange={jest.fn()}
          />
        </>,
      );
      expect(
        screen.getByRole("region", { name: "Остаток счёта" }),
      ).not.toHaveTextContent("Скопировать ID");
      const copy = screen.getByRole("button", { name: "Скопировать ID счёта" });
      fireEvent.click(copy);
      if (supported) {
        expect(await screen.findByText("ID счёта скопирован")).toBeVisible();
        expect(writeText).toHaveBeenCalledWith(recipient);
      } else {
        const manual = await screen.findByText(recipient);
        fireEvent.blur(copy);
        expect(manual).toBeVisible();
      }
    } finally {
      if (descriptor) Object.defineProperty(navigator, "clipboard", descriptor);
      else Reflect.deleteProperty(navigator, "clipboard");
    }
  },
);

it("saves a plan without reserving funds, then opens the transfer link and waits for confirmation", async () => {
  const { plans, quotes, confirmed, planId } = openTransfer(
    false,
    false,
    false,
    undefined,
    true,
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Запланировать перевод" }),
  );
  change(screen.getByLabelText("Дата перевода"), "2031-02-01");
  change(address(), recipient);
  change(amount(), "150,00");
  const purpose = "Аренда #1 & 2 + залог";
  change(screen.getByLabelText("Назначение перевода"), purpose);
  const save = screen.getByRole("button", { name: "Сохранить план" });
  await waitFor(() => expect(save).toBeEnabled());
  change(amount(), "50,00");
  fireEvent.click(save);
  const link = await screen.findByRole("link", { name: /Выполнить/ });
  expect(link).toHaveAttribute("data-id", planId);
  expect(link).toHaveAttribute("data-model", "transaction");
  expect(link).toHaveTextContent(purpose);
  expect(link).toHaveTextContent(recipient);
  expect(link).toHaveTextContent("50 USD");
  const localMidnight = new Date(2031, 1, 1).toISOString();
  expect(link.querySelector("time")).toHaveAttribute("datetime", localMidnight);
  expect(link.querySelector("time")).toHaveTextContent(/^1 февр?\.? 2031 г\.$/);
  expect(plans).toEqual([
    expect.objectContaining({
      state: "planned",
      direction: "expense",
      amount: "50",
      currencyId,
      purpose,
      eventAt: localMidnight,
      transfer: { senderWalletId: walletId, recipientWalletId: recipient },
    }),
  ]);
  expect(quotes).toEqual([]);
  expect(confirmed).toEqual([]);
  const url = new URL(link.getAttribute("href")!, window.location.origin);
  expect(url.pathname).toBe(
    "/ru/rbac/subjects/billing-module/wallets/" + walletId + "/transfer",
  );
  expect(Object.fromEntries(url.searchParams)).toEqual({
    planId,
    recipientWalletId: recipient,
    currencyId,
    amount: "50",
    purpose,
  });
  cleanup();
  jest.restoreAllMocks();
  window.history.replaceState(null, "", url);
  const payment = openTransfer();
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(address()).toHaveValue(recipient);
  expect(amount()).toHaveValue("50");
  expect(screen.getByLabelText("Назначение перевода")).toHaveValue(purpose);
  await waitFor(() => expect(proceed()).toBeEnabled());
  expect(payment.quotes).toEqual([]);
  fireEvent.click(proceed());
  const confirm = await screen.findByRole("button", {
    name: "Подтвердить перевод",
  });
  expect(payment.quotes).toEqual([
    expect.objectContaining({
      recipientWalletId: recipient,
      purpose,
      quantity: "50",
      currencyId,
    }),
  ]);
  expect(payment.confirmed).toEqual([]);
  fireEvent.click(confirm);
  await screen.findByRole("heading", { name: "Перевод выполнен" });
  expect(payment.confirmed).toEqual([
    {
      planId,
      quoteId,
      operationKey: expect.any(String),
      expectedRemaining: "50",
      complete: true,
    },
  ]);
});

it("keeps an incomplete planned transfer link from becoming an ordinary payment", () => {
  window.history.replaceState(
    null,
    "",
    "/transfer?planId=" + crypto.randomUUID() + "&amount=50",
  );
  const { quotes, confirmed } = openTransfer();
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Ссылка на перевод неполная",
  );
  expect(screen.queryByRole("button", { name: "Продолжить" })).toBeNull();
  expect(quotes).toEqual([]);
  expect(confirmed).toEqual([]);
});

it.each([false, true])(
  "edits 20 USD to 15 USD and confirms the chosen plan outcome (close: %s)",
  async (close) => {
    const planId = crypto.randomUUID();
    const params = new URLSearchParams({
      planId,
      recipientWalletId: recipient,
      amount: "20",
      currencyId,
      purpose: "Аренда",
    });
    window.history.replaceState(null, "", "/transfer?" + params);
    const payment = openTransfer();
    await waitFor(() => expect(proceed()).toBeEnabled());
    expect(address()).toHaveAttribute("readonly");
    expect(amount()).not.toHaveAttribute("readonly");
    change(amount(), "20,01");
    expect(proceed()).toBeDisabled();
    expect(screen.queryByRole("checkbox")).toBeNull();
    change(amount(), "15");
    const checkbox = screen.getByRole("checkbox", {
      name: "Считать план выполненным полностью",
    });
    expect(checkbox).not.toBeChecked();
    expect(screen.getByText(/В плане останется 5 USD/)).toBeVisible();
    if (close) fireEvent.click(checkbox);
    fireEvent.click(proceed());
    const confirm = await screen.findByRole("button", {
      name: "Подтвердить перевод",
    });
    expect(
      screen.getByText(close ? "План будет закрыт" : "В плане останется 5 USD"),
    ).toBeVisible();
    expect(payment.quotes).toEqual([
      expect.objectContaining({ quantity: "15", recipientWalletId: recipient }),
    ]);
    expect(payment.confirmed).toEqual([]);
    fireEvent.click(confirm);
    await screen.findByRole("heading", { name: "Перевод выполнен" });
    expect(payment.confirmed).toEqual([
      {
        quoteId,
        planId,
        operationKey: expect.any(String),
        expectedRemaining: "20",
        complete: close,
      },
    ]);
  },
);
