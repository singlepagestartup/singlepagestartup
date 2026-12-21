import { providerIdentityRelationVariants } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as SubjectsToIdentities } from "@sps/rbac/relations/subjects-to-identities/frontend/component";
import { Component as Identity } from "@sps/rbac/models/identity/frontend/component";
import { Component as SocialModuleProfileListOverviewDefault } from "../social-module/profile/list/overview-default/Component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col gap-1")}
    >
      <p className="font-bold text-4xl">Id: {props.data.id}</p>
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
        {({ data }) => {
          if (!data?.length) {
            return;
          }

          return (
            <div className="w-full flex flex-col gap-3">
              {data.map((subjectToIdentity) => {
                return (
                  <Identity
                    language={props.language}
                    key={subjectToIdentity.id}
                    isServer={props.isServer}
                    variant="find"
                    apiProps={{
                      params: {
                        filters: {
                          and: [
                            {
                              column: "id",
                              method: "eq",
                              value: subjectToIdentity.identityId,
                            },
                          ],
                        },
                      },
                    }}
                  >
                    {({ data: identitities }) => {
                      return identitities?.map((identity) => {
                        return (
                          <div
                            key={identity.id}
                            data-module="rbac"
                            data-relation="subjects-to-identities"
                            data-id={subjectToIdentity.id}
                            data-variant={subjectToIdentity.variant}
                            className="contents"
                          >
                            <Identity
                              language={props.language}
                              isServer={props.isServer}
                              variant="default"
                              data={identity}
                            />
                          </div>
                        );
                      });
                    }}
                  </Identity>
                );
              })}
            </div>
          );
        }}
      </SubjectsToIdentities>
      <SocialModuleProfileListOverviewDefault
        isServer={props.isServer}
        variant="social-module-profile-list-overview-default"
        data={props.data}
        language={props.language}
      />
    </div>
  );
}
