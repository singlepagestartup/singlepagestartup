"use client";

import { providerIdentityRelationVariants } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { Component as RbacModuleSubjectsToIdentities } from "@sps/rbac/relations/subjects-to-identities/frontend/component";
import { Button } from "@sps/shared-ui-shadcn";
import Link from "next/link";
import { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  return (
    <Subject
      language={props.language}
      isServer={false}
      variant="authentication-me-default"
    >
      {({ data: subject }) => {
        if (!subject) {
          return;
        }

        return (
          <div className="ml-auto flex flex-col w-fit p-2">
            <RbacModuleSubjectsToIdentities
              language={props.language}
              isServer={false}
              variant="find"
              apiProps={{
                params: {
                  filters: {
                    and: [
                      {
                        column: "variant",
                        method: "notInArray",
                        value: [...providerIdentityRelationVariants],
                      },
                      {
                        column: "subjectId",
                        method: "eq",
                        value: subject?.id,
                      },
                    ],
                  },
                },
              }}
            >
              {({ data }) => {
                if (!data?.length) {
                  return (
                    <Button variant="outline" asChild={true}>
                      <Link href="/rbac/subject/authentication/select-method">
                        Login
                      </Link>
                    </Button>
                  );
                }

                return (
                  <Subject
                    variant="authentication-button-default"
                    language={props.language}
                    data={subject}
                    isServer={false}
                  />
                );
              }}
            </RbacModuleSubjectsToIdentities>
          </div>
        );
      }}
    </Subject>
  );
}
