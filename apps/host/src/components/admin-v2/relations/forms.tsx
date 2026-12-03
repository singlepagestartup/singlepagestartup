"use client";

import {
  lazy,
  Suspense,
  type ComponentType,
  type LazyExoticComponent,
} from "react";
import { workflowResources } from "@sps/crm/frontend/component/src/lib/admin/workflow/resources";
import { isEditableOrderFileLink } from "@sps/ecommerce/relations/orders-to-file-storage-module-files/sdk/model";
import type { IModel as StoreGrant } from "@sps/rbac/relations/subjects-to-ecommerce-module-stores/sdk/model";
import type { IModel as Identity } from "@sps/rbac/models/identity/sdk/model";
import type { IEndpointProps, IRelationControls } from "./interface";
import { adminModelForms } from "./model-forms";
import { adminRelationForms } from "./relation-forms";
import { relationForm } from "./relation-form";

export const orderFilesRelation =
  "ecommerce/orders-to-file-storage-module-files";

function endpoint(load: () => Promise<ComponentType<IEndpointProps>>) {
  return lazy(async () => ({ default: await load() }));
}

export const endpointForms = new Map<
  string,
  LazyExoticComponent<ComponentType<IEndpointProps>>
>([
  ...Object.entries(adminModelForms),
  ...workflowResources.map(
    (resource) =>
      [
        "crm/" + resource,
        endpoint(async () => {
          const { WorkflowDetail } =
            await import("@sps/crm/frontend/component/src/lib/admin/workflow/client");
          return function WorkflowEndpoint({ id, language }: IEndpointProps) {
            return (
              <WorkflowDetail resource={resource} id={id} language={language} />
            );
          };
        }),
      ] as const,
  ),
  [
    "billing/transaction",
    endpoint(async () => {
      const { AdminV2Transaction } =
        await import("@sps/billing/models/transaction/frontend/component");
      return function TransactionEndpoint({ id, language }: IEndpointProps) {
        return (
          <AdminV2Transaction
            variant="admin-v2-details"
            isServer={false}
            language={language}
            transactionId={id}
          />
        );
      };
    }),
  ],
  [
    "billing/wallet",
    endpoint(async () => {
      const { AdminV2Wallet } =
        await import("@sps/billing/models/wallet/frontend/component");
      return function WalletEndpoint({ id, language }: IEndpointProps) {
        return (
          <AdminV2Wallet
            variant="admin-v2-details"
            isServer={false}
            language={language}
            walletId={id}
          />
        );
      };
    }),
  ],
  [
    "rbac/execution",
    endpoint(async () => {
      const { Component } =
        await import("@sps/rbac/models/execution/frontend/component");
      return function ExecutionEndpoint({ id, language }: IEndpointProps) {
        return (
          <Component
            variant="admin-v2-records"
            isServer={false}
            language={language}
            executionId={id}
            subjectAdminForm={({ data }) =>
              data
                ? renderEndpoint("rbac/subject", data.subjectId, language)
                : null
            }
          />
        );
      };
    }),
  ],
  [
    "rbac/identity",
    endpoint(async () => {
      const { Component } =
        await import("@sps/rbac/frontend/component/src/lib/admin-v2/overview/identity/admin-v2-form");
      return function IdentityEndpoint({
        id,
        language,
        providerIdentity,
      }: IEndpointProps) {
        return (
          <Component
            variant="admin-v2-form"
            isServer={false}
            language={language}
            providerIdentity={providerIdentity}
            data={{ id } as Identity}
          />
        );
      };
    }),
  ],
  [
    "file-storage/file",
    endpoint(async () => {
      const { LinkedFile } =
        await import("@sps/rbac/frontend/component/src/lib/admin-v2/overview/subject/admin-v2-form/LinkedFile");
      return LinkedFile;
    }),
  ],
]);

function renderEndpoint(key: string, id: string, language: string) {
  const Endpoint = endpointForms.get(key);
  return Endpoint ? (
    <Suspense fallback={<p role="status">Loading record…</p>}>
      <Endpoint id={id} language={language} />
    </Suspense>
  ) : null;
}

export const reverseRelationPanels = new Map([
  [
    "billing/wallet:rbac/subjects-to-billing-module-wallets",
    endpoint(async () => {
      const { Component } =
        await import("@sps/rbac/relations/subjects-to-billing-module-wallets/frontend/component");
      return function WalletSubjects({ id, language }: IEndpointProps) {
        return (
          <Component
            language={language}
            isServer={false}
            variant="find"
            show="subject"
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "billingModuleWalletId",
                      method: "eq",
                      value: id,
                    },
                  ],
                },
              },
            }}
            leftModelAdminFormLabel="Subject"
            leftModelAdminForm={({ data }) =>
              data
                ? renderEndpoint("rbac/subject", data.subjectId, language)
                : null
            }
            rightModelAdminFormLabel="Wallet"
            rightModelAdminForm={({ data }) =>
              data
                ? renderEndpoint(
                    "billing/wallet",
                    data.billingModuleWalletId,
                    language,
                  )
                : null
            }
          />
        );
      };
    }),
  ],
  [
    "file-storage/file:rbac/subjects-to-file-storage-module-files",
    endpoint(async () => {
      const { Component } =
        await import("@sps/rbac/relations/subjects-to-file-storage-module-files/frontend/component");
      return function FileSubjects({ id, language }: IEndpointProps) {
        return (
          <Component
            language={language}
            isServer={false}
            variant="find"
            show="subject"
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "fileStorageModuleFileId",
                      method: "eq",
                      value: id,
                    },
                  ],
                },
              },
            }}
            leftModelAdminFormLabel="Subject"
            leftModelAdminForm={({ data }) =>
              data
                ? renderEndpoint("rbac/subject", data.subjectId, language)
                : null
            }
            rightModelAdminFormLabel="File"
            rightModelAdminForm={({ data }) =>
              data
                ? renderEndpoint(
                    "file-storage/file",
                    data.fileStorageModuleFileId,
                    language,
                  )
                : null
            }
          />
        );
      };
    }),
  ],
]);

export const relationControls = new Map<
  string,
  () => Promise<IRelationControls>
>([
  ...Object.entries(adminRelationForms),
  [
    orderFilesRelation,
    async () => {
      const controls = await relationForm(
        () =>
          import("@sps/ecommerce/relations/orders-to-file-storage-module-files/frontend/component"),
        () =>
          import("@sps/ecommerce/relations/orders-to-file-storage-module-files/sdk/client").then(
            ({ api }) => api.delete,
          ),
      );
      return { ...controls, canEdit: isEditableOrderFileLink };
    },
  ],
  [
    "rbac/subjects-to-ecommerce-module-stores",
    async () => {
      const [{ Component }, { api }] = await Promise.all([
        import("@sps/rbac/relations/subjects-to-ecommerce-module-stores/frontend/component"),
        import("@sps/rbac/relations/subjects-to-ecommerce-module-stores/sdk/client"),
      ]);
      return {
        Editor: function StoreGrantEditor({ scope, data }) {
          return (
            <Component
              variant="admin-v2-form"
              isServer={false}
              language={scope.language}
              data={data as StoreGrant | undefined}
              subjectId={scope.module === "rbac" ? scope.id : undefined}
              ecommerceModuleStoreId={
                scope.module === "ecommerce" ? scope.id : undefined
              }
            />
          );
        },
        canEdit: (row) =>
          Reflect.get(row, "variant") !== "assistant" &&
          !Reflect.get(row, "customerSubjectId"),
        useDelete: api.delete,
      };
    },
  ],
]);
