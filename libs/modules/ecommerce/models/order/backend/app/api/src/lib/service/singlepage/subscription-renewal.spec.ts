import type { IPaymentAllocationSelection } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/sdk/model";
import { createOrderBootstrap } from "../../bootstrap";
import { createAppAssembly } from "@sps/shared-backend-api";
import { createService as createReservations } from "@sps/ecommerce/relations/orders-to-billing-module-payment-intents/backend/app/api/src/lib/bootstrap";
import { createService as createPaymentIntent } from "@sps/billing/models/payment-intent/backend/app/api/src/lib/bootstrap";

function allocationSelection(
  id: string,
  orderId: string,
  intentId: string,
): IPaymentAllocationSelection {
  const now = new Date("2026-01-01T00:00:00Z");
  return {
    id,
    orderId,
    billingModulePaymentIntentId: intentId,
    createdAt: now,
    updatedAt: now,
    variant: "default",
    orderIndex: 0,
    className: null,
    reservationQuantity: 0,
    reservationStatus: "none",
    depositCreditedAt: null,
    purchaseSnapshot: null,
    offerId: null,
    orderLineId: null,
  };
}

it("refuses to cancel a recurring intent shared with another Product order", async () => {
  const assembly = createAppAssembly();
  const reservations = createReservations(assembly);
  const findSelection = jest
    .spyOn(reservations, "findSelection")
    .mockResolvedValue([
      allocationSelection("first", "order", "shared"),
      allocationSelection("second", "other-product", "shared"),
    ]);
  const paymentIntent = createPaymentIntent(assembly);
  const stop = jest
    .spyOn(paymentIntent, "stopSubscriptionRenewal")
    .mockResolvedValue(undefined);
  jest
    .spyOn(paymentIntent, "hasProviderManagedSubscriptionRenewal")
    .mockResolvedValue(true);
  const service = createOrderBootstrap(
    reservations,
    paymentIntent,
  ).createService(assembly);
  jest.spyOn(service, "findByIdExtended").mockImplementation(
    jest.fn().mockResolvedValue({
      ordersToBillingModulePaymentIntents: [
        {
          billingModulePaymentIntent: {
            id: "shared",
            type: "subscription",
            amount: 100,
          },
        },
      ],
    }),
  );
  expect(await service.hasSharedSubscriptionRenewal({ id: "order" })).toBe(
    true,
  );
  await expect(
    service.stopSubscriptionRenewal({ id: "order" }),
  ).rejects.toThrow("Shared recurring payment requires reconciliation");
  expect(findSelection).toHaveBeenCalledWith({
    params: {
      filters: {
        and: [
          {
            column: "billingModulePaymentIntentId",
            method: "inArray",
            value: ["shared"],
          },
        ],
      },
    },
  });
  expect(stop).not.toHaveBeenCalled();
});
