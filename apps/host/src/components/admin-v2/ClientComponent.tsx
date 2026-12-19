"use client";

import { Component as RbacRole } from "@sps/rbac/models/role/frontend/component";
import { Component as RbacSubject } from "@sps/rbac/models/subject/frontend/component";
import { Component as RbacSubjectsToRoles } from "@sps/rbac/relations/subjects-to-roles/frontend/component";
import { AdminRelationsProvider } from "./relations/ClientComponent";
import { Component as Access } from "../admin/access";
import { Component as AdminContent } from "./Component";
import type { IClientComponentProps } from "./interface";

export function Component(props: IClientComponentProps) {
  const signInQuery = new URLSearchParams({ returnTo: props.url });
  return (
    <RbacSubject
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
            <RbacSubjectsToRoles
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
                  <RbacRole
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
                        <AdminRelationsProvider>
                          <AdminContent
                            isServer={false}
                            url={props.url}
                            language={props.language}
                            className={props.className}
                          />
                        </AdminRelationsProvider>
                      );
                    }}
                  </RbacRole>
                );
              }}
            </RbacSubjectsToRoles>
          </Access>
        );
      }}
    </RbacSubject>
  );
}
