import { subscriptionIntervalLabel } from "./subscription-interval";

jest.mock("./startup/subscription-intervals.json", () => ({
  ru: { month: "ежемесячно" },
  fr: { month: "chaque mois" },
}));

it("uses Startup billing interval labels and inherits other translations", () => {
  expect(subscriptionIntervalLabel("month", "ru")).toBe("ежемесячно");
  expect(subscriptionIntervalLabel("week", "ru")).toBe("каждую неделю");
  expect(subscriptionIntervalLabel("month", "fr-FR")).toBe("chaque mois");
  expect(subscriptionIntervalLabel("month", "en")).toBe("every month");
  expect(subscriptionIntervalLabel(undefined, "en")).toBe("");
});
