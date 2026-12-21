import { IComponentProps } from "./interface";
import { Component as RbacModuleSubjectsToSocialModuleProfiles } from "@sps/rbac/relations/subjects-to-social-module-profiles/frontend/component";
import { Component as SocialModuleProfile } from "@sps/social/models/profile/frontend/component";

export function Component(props: IComponentProps) {
  return (
    <RbacModuleSubjectsToSocialModuleProfiles
      language={props.language}
      isServer={props.isServer}
      variant="find"
      apiProps={{
        params: {
          filters: {
            and: [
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
        return data?.map((subjectToSocialModuleProfile) => {
          return (
            <SocialModuleProfile
              language={props.language}
              key={subjectToSocialModuleProfile.id}
              isServer={props.isServer}
              variant="find"
              apiProps={{
                params: {
                  filters: {
                    and: [
                      {
                        column: "id",
                        method: "eq",
                        value:
                          subjectToSocialModuleProfile.socialModuleProfileId,
                      },
                    ],
                  },
                },
              }}
            >
              {({ data: socialModuleProfiles }) => {
                return socialModuleProfiles?.map((socialModuleProfile) => {
                  return (
                    <div
                      key={socialModuleProfile.id}
                      data-module="rbac"
                      data-relation="subjects-to-social-module-profiles"
                      data-id={subjectToSocialModuleProfile.id}
                      data-variant={subjectToSocialModuleProfile.variant}
                      className="contents"
                    >
                      <SocialModuleProfile
                        isServer={props.isServer}
                        variant="button-default"
                        data={socialModuleProfile}
                        language={props.language}
                      />
                    </div>
                  );
                });
              }}
            </SocialModuleProfile>
          );
        });
      }}
    </RbacModuleSubjectsToSocialModuleProfiles>
  );
}
