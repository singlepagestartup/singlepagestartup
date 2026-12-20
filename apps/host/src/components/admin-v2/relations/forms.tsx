"use client";

import { Suspense, type ComponentType } from "react";
import { Component as BillingTransaction } from "@sps/billing/models/transaction/frontend/component";
import { Component as BillingWallet } from "@sps/billing/models/wallet/frontend/component";
import { Component as RbacIdentity } from "@sps/rbac/frontend/component/src/lib/admin-v2/overview/identity/admin-v2-form";
import { LinkedFile } from "@sps/rbac/frontend/component/src/lib/admin-v2/overview/subject/admin-v2-form/LinkedFile";
import { Component as RbacExecution } from "@sps/rbac/models/execution/frontend/component";
import type { IModel as Identity } from "@sps/rbac/models/identity/sdk/model";
import { Component as RbacSubjectsToIdentities } from "@sps/rbac/relations/subjects-to-identities/frontend/component";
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
    [
      "rbac/subjects-to-identities",
      function IdentityAssociationEndpoint({ id, language }) {
        return (
          <RbacSubjectsToIdentities
            variant="admin-v2-table"
            isServer={false}
            language={language}
            allowCreate={false}
            apiProps={{
              params: {
                filters: { and: [{ column: "id", method: "eq", value: id }] },
              },
            }}
          />
        );
      },
    ],
  ],
);

const relationForms = new Map<
  string,
  ComponentType<IAdminRelationEndpointProps>
>();
for (const [module, bindings] of Object.entries(modules)) {
  if (!bindings) continue;
  for (const [name, binding] of Object.entries(bindings.relationBindings)) {
    const renderForm = binding?.renderForm;
    if (!renderForm || binding.editable === false) continue;
    relationForms.set(
      `${module}/${name}`,
      function RelationEndpoint({ id, language }) {
        return renderForm({
          data: { id },
          scope: { module, name, id, language },
        });
      },
    );
  }
}

export function endpointForm(module: string, name: string) {
  const key = `${module}/${name}`;
  if (
    key === "rbac/identity" ||
    key === "rbac/subjects-to-identities" ||
    key === "file-storage/file"
  ) {
    return detailForms.get(key);
  }
  return (
    modules[module]?.modelForms[name] ??
    relationForms.get(key) ??
    detailForms.get(key)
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

export const reverseRelationPanels = new Map<
  string,
  ComponentType<IAdminRelationEndpointProps>
>();
