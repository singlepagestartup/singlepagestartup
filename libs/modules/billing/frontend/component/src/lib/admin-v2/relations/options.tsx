import type { IAdminRelationOptions } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";

const checkoutHistory = { editable: false, replaceConfigured: true } as const;

const walletColumns = [
  "senderWalletId",
  "recipientWalletId",
  "providerWalletId",
  "advanceRecipientWalletId",
] as const;

export const relationOptions: Readonly<
  Record<string, IAdminRelationOptions | undefined>
> = {
  "payment-intents-to-currencies": checkoutHistory,
  "payment-intents-to-invoices": checkoutHistory,
  "transactions-to-wallets": {
    getEndpointOptions: (scope, row) => {
      if (scope.module !== "billing" || scope.name !== "wallet") return {};
      return {
        rightColumn: walletColumns.find(
          (column) => Reflect.get(row, column) === scope.id,
        ),
      };
    },
  },
};
