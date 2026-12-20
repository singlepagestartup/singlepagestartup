import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as SubjectsToSocialModuleProfiles } from "@sps/rbac/relations/subjects-to-social-module-profiles/frontend/component";
import { Component as SocialModuleProfile } from "@sps/social/models/profile/frontend/component";
export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      <SubjectsToSocialModuleProfiles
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
                  value: props.data?.id,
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
                          variant="overview-default"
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
      </SubjectsToSocialModuleProfiles>
    </div>
  );
}
