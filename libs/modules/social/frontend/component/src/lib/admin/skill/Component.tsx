"use client";

import { Component as ParentComponent } from "@sps/social/models/skill/frontend/component";

import { Component as ProfilesToSkills } from "@sps/social/relations/profiles-to-skills/frontend/component";

export function Component({ language }: { language: string }) {
  return (
    <ParentComponent
      language={language}
      isServer={false}
      variant="admin-table"
      adminForm={(props) => {
        return (
          <ParentComponent
            language={props.language}
            isServer={false}
            data={props.data}
            variant="admin-form"
            profilesToSkills={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <ProfilesToSkills
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
                  defaultSkillId={data.id}
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "skillId",
                            method: "eq",
                            value: data.id,
                          },
                        ],
                      },
                    },
                  }}
                />
              );
            }}
          />
        );
      }}
    />
  );
}
