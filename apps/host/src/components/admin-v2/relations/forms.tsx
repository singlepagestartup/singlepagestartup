"use client";

import { Suspense, type ComponentType } from "react";
import { Component as BillingTransaction } from "@sps/billing/models/transaction/frontend/component";
import { Component as BillingWallet } from "@sps/billing/models/wallet/frontend/component";
import { WorkflowRelationDetail } from "@sps/crm/frontend/component/src/lib/admin/workflow/client";
import { workflowRelations } from "@sps/crm/frontend/component/src/lib/admin/workflow/resources";
import { Component as RbacIdentity } from "@sps/rbac/frontend/component/src/lib/admin-v2/overview/identity/admin-v2-form";
import { LinkedFile } from "@sps/rbac/frontend/component/src/lib/admin-v2/overview/subject/admin-v2-form/LinkedFile";
import { Component as RbacExecution } from "@sps/rbac/models/execution/frontend/component";
import type { IModel as Identity } from "@sps/rbac/models/identity/sdk/model";
import { Component as RbacSubjectsToBillingWallets } from "@sps/rbac/relations/subjects-to-billing-module-wallets/frontend/component";
import { Component as RbacSubjectsToFileStorageFiles } from "@sps/rbac/relations/subjects-to-file-storage-module-files/frontend/component";
import type { IAdminRelationEndpointProps } from "@sps/shared-frontend-components/singlepage/admin-v2/table/interface";
import type { IAdminRelationBinding } from "@sps/shared-frontend-components/singlepage/admin-v2/table/relations";
import { adminModules } from "./bindings";

interface IAdminModule {
  modelForms: Readonly<
    Record<string, ComponentType<IAdminRelationEndpointProps> | undefined>
  >;
  relationBindings: Readonly<Record<string, IAdminRelationBinding | undefined>>;
}

const modules: Readonly<Record<string, IAdminModule | undefined>> =
  adminModules;

export function relationBinding(module: string, name: string) {
  return modules[module]?.relationBindings[name];
}

const detailForms = new Map<string, ComponentType<IAdminRelationEndpointProps>>(
  [
    ...workflowRelations.map(
      (resource) =>
        [
          "crm/" + resource,
          function WorkflowEndpoint({
            id,
            language,
          }: IAdminRelationEndpointProps) {
            return (
              <WorkflowRelationDetail
                resource={resource}
                id={id}
                language={language}
              />
            );
          },
        ] as const,
    ),
    [
      "billing/transaction",
      function TransactionEndpoint({ id, language }) {
        return (
          <BillingTransaction
            variant="admin-v2-details"
            isServer={false}
            language={language}
            transactionId={id}
          />
        );
      },
    ],
    [
      "billing/wallet",
      function WalletEndpoint({ id, language }) {
        return (
          <BillingWallet
            variant="admin-v2-details"
            isServer={false}
            language={language}
            walletId={id}
          />
        );
      },
    ],
    [
      "rbac/execution",
      function ExecutionEndpoint({ id, language }) {
        return (
          <RbacExecution
            variant="admin-v2-records"
            isServer={false}
            language={language}
            executionId={id}
            subjectAdminForm={({ data }) =>
              data &&
              renderEndpoint("rbac", "subject", data.subjectId, language)
            }
          />
        );
      },
    ],
    [
      "rbac/identity",
      function IdentityEndpoint({ id, language, providerIdentity }) {
        return (
          <RbacIdentity
            variant="admin-v2-form"
            isServer={false}
            language={language}
            providerIdentity={providerIdentity}
            data={{ id } as Identity}
          />
        );
      },
    ],
    ["file-storage/file", LinkedFile],
  ],
);

export function endpointForm(module: string, name: string) {
  return (
    detailForms.get(module + "/" + name) ?? modules[module]?.modelForms[name]
  );
}

function renderEndpoint(
  module: string,
  name: string,
  id: string,
  language: string,
) {
  const Endpoint = endpointForm(module, name);
  return Endpoint ? (
    <Suspense fallback={<p role="status">Loading record…</p>}>
      <Endpoint id={id} language={language} />
    </Suspense>
  ) : null;
}

function WalletSubjects({ id, language }: IAdminRelationEndpointProps) {
  return (
    <RbacSubjectsToBillingWallets
      language={language}
      isServer={false}
      variant="find"
      show="subject"
      apiProps={{
        params: {
          filters: {
            and: [{ column: "billingModuleWalletId", method: "eq", value: id }],
          },
        },
      }}
      leftModelAdminFormLabel="Subject"
      leftModelAdminForm={({ data }) =>
        data && renderEndpoint("rbac", "subject", data.subjectId, language)
      }
      rightModelAdminFormLabel="Wallet"
      rightModelAdminForm={({ data }) =>
        data &&
        renderEndpoint(
          "billing",
          "wallet",
          data.billingModuleWalletId,
          language,
        )
      }
    />
  );
}

function FileSubjects({ id, language }: IAdminRelationEndpointProps) {
  return (
    <RbacSubjectsToFileStorageFiles
      language={language}
      isServer={false}
      variant="find"
      show="subject"
      apiProps={{
        params: {
          filters: {
            and: [
              { column: "fileStorageModuleFileId", method: "eq", value: id },
            ],
          },
        },
      }}
      leftModelAdminFormLabel="Subject"
      leftModelAdminForm={({ data }) =>
        data && renderEndpoint("rbac", "subject", data.subjectId, language)
      }
      rightModelAdminFormLabel="File"
      rightModelAdminForm={({ data }) =>
        data &&
        renderEndpoint(
          "file-storage",
          "file",
          data.fileStorageModuleFileId,
          language,
        )
      }
    />
  );
}

export const reverseRelationPanels = new Map([
  ["billing/wallet:rbac/subjects-to-billing-module-wallets", WalletSubjects],
  [
    "file-storage/file:rbac/subjects-to-file-storage-module-files",
    FileSubjects,
  ],
]);
