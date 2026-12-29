"use client";

import { Component as RbacModuleRole } from "@sps/rbac/models/role/frontend/component";
import { Component as RbacModuleSubject } from "@sps/rbac/models/subject/frontend/component";
import { Component as RbacModuleSubjectsToRoles } from "@sps/rbac/relations/subjects-to-roles/frontend/component";
import { AdminRelationsProvider } from "./relations/ClientComponent";
import { AdminRecordAccess } from "@sps/shared-frontend-components/singlepage/admin-v2/table-controller/Access";
import { RecordPermission } from "./RecordPermission";
import { QueryScopeProvider } from "@sps/shared-frontend-client-api";
import { Component as Access } from "../admin/access";
import { Component as AdminContent } from "./Component";
import type { IClientComponentProps } from "./interface";
import { useCallback } from "react";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";

export function Component(props: IClientComponentProps) {
  const signInQuery = new URLSearchParams({ returnTo: props.url });
  const billingHref = `/${props.language}${ADMIN_BASE_PATH}/billing`;
  const executionListHref = `/${props.language}${ADMIN_BASE_PATH}/rbac/execution`;
  const walletHref = useCallback(
    (id: string) => `${billingHref}/wallet/${encodeURIComponent(id)}`,
    [billingHref],
  );
  const transactionHref = useCallback(
    (id: string) => `${billingHref}/transaction/${encodeURIComponent(id)}`,
    [billingHref],
  );
  const executionHref = useCallback(
    (id: string) => `${executionListHref}/${encodeURIComponent(id)}`,
    [executionListHref],
  );
  const storeWalletAssignmentsHref = useCallback(
    (slug: string) =>
      `/${props.language}/ecommerce/stores/${encodeURIComponent(slug)}/settings`,
    [props.language],
  );
  return (
    <RbacModuleSubject
      language={props.language}
      isServer={false}
      variant="authentication-me-default"
      waitForAuthenticationInit
      unauthenticatedRedirectHref={`/${props.language}/rbac/subject/authentication/email-and-password?${signInQuery}`}
    >
      {({ data: me, authenticated }) => {
        if (!me || !authenticated) {
          return null;
        }

        return (
          <Access language={props.language} subjectId={me.id}>
            <RbacModuleSubjectsToRoles
              language={props.language}
              isServer={false}
              variant="find"
              apiProps={{
                params: {
                  filters: {
                    and: [{ column: "subjectId", method: "eq", value: me.id }],
                  },
                },
              }}
            >
              {({ data: subjectsToRoles }) => {
                if (!subjectsToRoles?.length) {
                  return null;
                }

                return (
                  <RbacModuleRole
                    language={props.language}
                    isServer={false}
                    variant="find"
                    apiProps={{
                      params: {
                        filters: {
                          and: [
                            {
                              column: "id",
                              method: "inArray",
                              value: subjectsToRoles.map(
                                (relation) => relation.roleId,
                              ),
                            },
                            {
                              column: "slug",
                              method: "eq",
                              value: "admin",
                            },
                          ],
                        },
                      },
                    }}
                  >
                    {({ data: roles }) => {
                      if (!roles?.length) {
                        return null;
                      }

                      return (
                        <AdminRecordAccess.Provider
                          key={me.id}
                          value={{
                            subjectId: me.id,
                            Check: RecordPermission,
                            Scope: QueryScopeProvider,
                          }}
                        >
                          <AdminRelationsProvider>
                            <AdminContent
                              isServer={false}
                              url={props.url}
                              language={props.language}
                              className={props.className}
                              billingHref={billingHref}
                              executionListHref={executionListHref}
                              walletHref={walletHref}
                              transactionHref={transactionHref}
                              executionHref={executionHref}
                              storeWalletAssignmentsHref={
                                storeWalletAssignmentsHref
                              }
                            />
                          </AdminRelationsProvider>
                        </AdminRecordAccess.Provider>
                      );
                    }}
                  </RbacModuleRole>
                );
              }}
            </RbacModuleSubjectsToRoles>
          </Access>
        );
      }}
    </RbacModuleSubject>
  );
}
