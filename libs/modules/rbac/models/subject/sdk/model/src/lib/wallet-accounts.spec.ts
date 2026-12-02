import { walletCommandSchema } from "./wallet-accounts";

it("leaves product refunds to the project's return process", () => {
  expect(
    walletCommandSchema.safeParse({
      operation: "refund",
      storeId: "11111111-1111-4111-8111-111111111111",
      orderId: "22222222-2222-4222-8222-222222222222",
      transactionId: "33333333-3333-4333-8333-333333333333",
      amount: "1",
      operationKey: "return",
    }).success,
  ).toBe(false);
});
