"use client";

import { lazy, Suspense } from "react";
import { Component as RbacSubject } from "@sps/rbac/models/subject/frontend/component";
import { Component as RbacRole } from "@sps/rbac/models/role/frontend/component";
import { Component as RbacSubjectsToRoles } from "@sps/rbac/relations/subjects-to-roles/frontend/component";
import { Component as Access } from "./access";

const Dashboard = lazy(() =>
  import("./assets/Dashboard").then(({ Component }) => ({
    default: Component,
  })),
);

export function Component({ language }: { language: string }) {
  return (
    <RbacSubject
      language={language}
      isServer={false}
      variant="authentication-me-default"
    >
      {({ data: me, authenticated }) => {
        if (!me || !authenticated) {
          return;
        }

        return (
          <Access language={language} subjectId={me.id}>
            <RbacSubjectsToRoles
              language={language}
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
                  return;
                }

                return (
                  <RbacRole
                    language={language}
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
                        return;
                      }

                      return (
                        <Suspense fallback={null}>
                          <Dashboard
                            key={me.id}
                            language={language}
                            isServer={false}
                          />
                        </Suspense>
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
