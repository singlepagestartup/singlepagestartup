"use client";

import { Component as ParentComponent } from "@sps/rbac/models/identity/frontend/component";
import {
  Component as SubjectsToIdentities,
  ProviderIdentityRelations,
} from "@sps/rbac/relations/subjects-to-identities/frontend/component";
import { IComponentProps } from "./interface";
import { Component as Identity } from "../";
import { Component as Subject } from "../../subject";

export function Component(props: IComponentProps) {
  return (
    <ParentComponent
      language={props.language}
      isServer={false}
      data={props.data}
      variant="admin-v2-form"
      providerIdentityRelations={
        props.data?.id ? (
          <ProviderIdentityRelations
            language={props.language}
            endpoint="identityId"
            id={props.data.id}
          />
        ) : undefined
      }
      subjectsToIdentities={({ data }) => {
        if (!data) {
          return;
        }

        return (
          <SubjectsToIdentities
            language={props.language}
            isServer={false}
            variant="admin-v2-table"
            leftModelAdminFormLabel="Subject"
            rightModelAdminFormLabel="Identity"
            leftModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Subject
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.subjectId } as any}
                />
              );
            }}
            rightModelAdminForm={({ data }) => {
              if (!data) {
                return;
              }

              return (
                <Identity
                  language={props.language}
                  isServer={false}
                  variant="admin-v2-form"
                  data={{ id: data.identityId } as any}
                />
              );
            }}
            apiProps={{
              params: {
                filters: {
                  and: [
                    {
                      column: "identityId",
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
}
