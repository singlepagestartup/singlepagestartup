import { orderDisplayStatus, orderStatusLabel } from "./status";

jest.mock("./startup/status-labels.json", () => ({
  fr: { paid: "Payé", reserved: "Réservé" },
  en: { paid: "Received" },
}));

it("extends and overrides status labels without copying the base dictionary", () => {
  expect(orderStatusLabel("paid", "fr-FR")).toBe("Payé");
  expect(orderStatusLabel("reserved", "fr")).toBe("Réservé");
  expect(orderStatusLabel("paid", "en")).toBe("Received");
  expect(orderStatusLabel("new", "en")).toBe("New");
  expect(orderStatusLabel("unrecognized", "ru")).toBe("Статус неизвестен");
});

it("distinguishes a paid period from shipping and preserves terminal states", () => {
  const period = {
    subscriptionPeriodInvoiceId: "invoice",
    subscriptionPeriodEndsAt: new Date("2026-12-01T10:00:00Z"),
  };
  expect(orderDisplayStatus("delivering", null, period)).toBe(
    "subscription-paid",
  );
  expect(orderDisplayStatus("requested_cancelation", null, period)).toBe(
    "renewal-stopped",
  );
  expect(
    orderDisplayStatus("delivering", null, {
      ...period,
      subscriptionRevokedAt: new Date(),
    }),
  ).toBe("subscription-revoked");
  expect(orderDisplayStatus("canceled", null, period)).toBe("canceled");
  expect(orderDisplayStatus("delivering", null, {})).toBe("delivering");
});
