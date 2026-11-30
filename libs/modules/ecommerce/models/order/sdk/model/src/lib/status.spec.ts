import { orderStatusLabel } from "./status";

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
