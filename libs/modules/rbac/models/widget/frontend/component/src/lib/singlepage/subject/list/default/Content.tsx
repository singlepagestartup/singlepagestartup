import { providerIdentityRelationVariants } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { Component as RbacModuleSubjectsToIdentities } from "@sps/rbac/relations/subjects-to-identities/frontend/component";
import type { IContentProps } from "./interface";
export function Component(props: IContentProps) {
  return (
    <Subject language={props.language} isServer={props.isServer} variant="find">
      {({ data }) => {
        return (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {data?.map((subject) => {
              return (
                /**
                 * Anonumus subjects does not have identities
                 */
                <RbacModuleSubjectsToIdentities
                  language={props.language}
                  key={subject.id}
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
                            value: subject.id,
                          },
                        ],
                      },
                    },
                  }}
                >
                  {({ data }) => {
                    return data?.map((entity) => {
                      return (
                        <div
                          key={entity.id}
                          data-module="rbac"
                          data-relation="subjects-to-identities"
                          data-id={entity.id}
                          data-variant={entity.variant}
                          className="contents"
                        >
                          <Subject
                            isServer={props.isServer}
                            variant="default"
                            data={subject}
                            language={props.language}
                          />
                        </div>
                      );
                    });
                  }}
                </RbacModuleSubjectsToIdentities>
              );
            })}
          </div>
        );
      }}
    </Subject>
  );
}
