import { providerIdentityRelationVariants } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import Link from "next/link";
import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Button } from "@sps/shared-ui-shadcn";
import { Component as SubjectsToIdentities } from "@sps/rbac/relations/subjects-to-identities/frontend/component";
import { Component as Identity } from "@sps/rbac/models/identity/frontend/component";
import { saveLanguageContext } from "@sps/shared-utils";
import { internationalization } from "@sps/shared-configuration";

export function Component(props: IComponentPropsExtended) {
  const href = saveLanguageContext(
    `/rbac/subjects/${props.data.slug}`,
    props.language,
    internationalization.languages,
  );

  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      <div className="flex items-center justify-between space-x-4">
        <div className="flex items-center space-x-4">
          <SubjectsToIdentities
            language={props.language}
            isServer={props.isServer}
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
                      value: props.data.id,
                    },
                  ],
                },
              },
            }}
          >
            {({ data: subjectsToIdentities }) => {
              return subjectsToIdentities?.map((link) => {
                return (
                  <Identity
                    language={props.language}
                    key={link.id}
                    isServer={props.isServer}
                    variant="find"
                    apiProps={{
                      params: {
                        filters: {
                          and: [
                            {
                              column: "id",
                              method: "eq",
                              value: link.identityId,
                            },
                          ],
                        },
                      },
                    }}
                  >
                    {({ data }) => {
                      return data?.map((identity) => {
                        return (
                          <p
                            key={identity.id}
                            data-module="rbac"
                            data-relation="subjects-to-identities"
                            data-id={link.id}
                            data-variant={props.variant}
                            className="text-sm font-medium leading-none"
                          >
                            <span
                              data-module="rbac"
                              data-model="identity"
                              data-id={identity.id}
                              data-variant={props.variant}
                            >
                              {identity.email}
                            </span>
                          </p>
                        );
                      });
                    }}
                  </Identity>
                );
              });
            }}
          </SubjectsToIdentities>
        </div>
        <Button variant="outline" asChild={true} className="w-fit">
          <Link href={href}>View profile</Link>
        </Button>
      </div>
    </div>
  );
}
