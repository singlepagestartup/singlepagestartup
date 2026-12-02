import { WorkRate } from "./work-rate";

it("calculates the USD charge from provider usage and the captured offer multiplier", () => {
  const tariff = {
    currencyId: "usd",
    settlementCurrency: "usd",
    formula: "provider_usd * (1 + work_markup_percent / 100)",
    inputs: { work_markup_percent: "100" },
  };
  const terms = {
    settlementCurrency: "usd" as const,
    workMultiplier: "1",
    workTariff: JSON.stringify(tariff),
  };
  expect(WorkRate.providerCost("0.0018").toFixed()).toBe("0.0018");
  expect(WorkRate.workCharge("0.0018", terms).toFixed()).toBe("0.0036");
  expect(WorkRate.workCharge("0.75", terms).toFixed()).toBe("1.5");
  for (const [markup, price] of [
    ["20", "1.2"],
    ["0", "1"],
  ]) {
    const inputs = { work_markup_percent: markup };
    expect(
      WorkRate.workCharge("1", {
        ...terms,
        workTariff: JSON.stringify({ ...tariff, inputs }),
      }).toFixed(),
    ).toBe(price);
  }
  tariff.inputs.work_markup_percent = "300";
  expect(WorkRate.workCharge("0.75", terms).toFixed()).toBe("1.5");
});

it("settles the entire request in USD with the recorded markup", () => {
  expect(WorkRate.requestCharge("2", "20").toFixed()).toBe("2.4");
  expect(WorkRate.requestCharge("0.12345678", "0").toFixed()).toBe(
    "0.12345678",
  );
});
