import { isEditableOrderFileLink } from "@sps/ecommerce/relations/orders-to-file-storage-module-files/sdk/model";
import type { IAdminRelationOptions } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";

const bankCurrencyVariants: ReadonlySet<unknown> = new Set([
  "bank-base-currency",
  "bank-quote-currency",
]);

const checkoutHistory = { editable: false, replaceConfigured: true } as const;

export const relationOptions: Readonly<
  Record<string, IAdminRelationOptions | undefined>
> = {
  "orders-to-billing-module-currencies": checkoutHistory,
  "orders-to-billing-module-payment-intents": checkoutHistory,
  "attributes-to-billing-module-currencies": {
    canEdit: (row) => !bankCurrencyVariants.has(Reflect.get(row, "variant")),
  },
  "stores-to-products-to-attributes": {
    canEdit: (row) => Reflect.get(row, "variant") !== "bank-price",
  },
  "orders-to-file-storage-module-files": {
    replaceConfigured: true,
    canEdit: isEditableOrderFileLink,
    getEndpointOptions: (scope, row) => {
      const fileId: unknown = Reflect.get(row, "privateReceiptFileId");
      const usePrivateFile =
        typeof fileId === "string" &&
        !!fileId &&
        (scope.module !== "file-storage" ||
          scope.name !== "file" ||
          scope.id === fileId);
      return {
        rightColumn: usePrivateFile ? "privateReceiptFileId" : undefined,
        rightProps: { readOnly: !isEditableOrderFileLink(row) },
      };
    },
    getFieldEndpointProps: (_column, row) => ({
      readOnly: !isEditableOrderFileLink(row),
    }),
  },
};
