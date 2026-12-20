import { Component as SubjectsToEcommerceModuleStores } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/frontend/component";
import type { IModel as StoreGrant } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/sdk/model";
import { providerIdentityRelationVariants } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import type { IAdminRelationOptions } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";

const providerVariants: ReadonlySet<unknown> = new Set(
  providerIdentityRelationVariants,
);

export const relationOptions: Readonly<
  Record<string, IAdminRelationOptions | undefined>
> = {
  "subjects-to-billing-module-payment-intents": {
    replaceConfigured: true,
  },
  "subjects-to-ecommerce-module-stores": {
    canEdit: (row) => Reflect.get(row, "variant") !== "assistant",
    renderForm: ({ scope, data }) => (
      <SubjectsToEcommerceModuleStores
        variant="admin-v2-form"
        isServer={false}
        language={scope.language}
        data={data as StoreGrant | undefined}
        subjectId={
          scope.module === "rbac" && scope.name === "subject"
            ? scope.id
            : undefined
        }
        ecommerceModuleStoreId={
          scope.module === "ecommerce" && scope.name === "store"
            ? scope.id
            : undefined
        }
      />
    ),
  },
  "subjects-to-identities": {
    canEdit: (row) => !providerVariants.has(Reflect.get(row, "variant")),
    getEndpointOptions: (_scope, row) => ({
      rightProps: {
        providerIdentity: providerVariants.has(Reflect.get(row, "variant")),
      },
    }),
  },
  execution: {
    getFieldEndpointProps: (column) =>
      column === "providerIdentityId" ? { providerIdentity: true } : undefined,
  },
};
