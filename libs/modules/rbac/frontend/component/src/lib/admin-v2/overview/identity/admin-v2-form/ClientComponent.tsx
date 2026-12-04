"use client";

import { Component as ParentComponent } from "@sps/rbac/models/identity/frontend/component";
import { ProviderDetails } from "@sps/rbac/models/identity/frontend/component/src/lib/singlepage/admin-v2/form/ProviderDetails";
import { Component as SubjectsToIdentities } from "@sps/rbac/relations/subjects-to-identities/frontend/component";
import { providerIdentityRelationVariants } from "@sps/rbac/relations/subjects-to-identities/sdk/model";
import type { IComponentProps } from "./interface";
import { Component as Identity } from "../";
import { Component as Subject } from "../../subject";

const providerVariants: ReadonlySet<string> = new Set(
  providerIdentityRelationVariants,
);

function IdentitySubjects({
  language,
  identityId,
  providerIdentity,
}: {
  language: string;
  identityId: string;
  providerIdentity?: boolean;
}) {
  return (
    <SubjectsToIdentities
      identityId={identityId}
      allowCreate={!providerIdentity}
      language={language}
      isServer={false}
      variant="admin-v2-table"
      leftModelAdminFormLabel="Subject"
      rightModelAdminFormLabel="Identity"
      leftModelAdminForm={({ data }) =>
        data && (
          <Subject
            language={language}
            isServer={false}
            variant="admin-v2-form"
            data={{ id: data.subjectId }}
          />
        )
      }
      rightModelAdminForm={({ data }) =>
        data && (
          <Identity
            language={language}
            isServer={false}
            variant="admin-v2-form"
            data={{ id: data.identityId }}
            providerIdentity={providerVariants.has(data.variant)}
          />
        )
      }
      apiProps={{
        params: {
          filters: {
            and: [{ column: "identityId", method: "eq", value: identityId }],
          },
        },
      }}
    />
  );
}

export function Component(props: IComponentProps) {
  if (props.providerIdentity && props.data?.id) {
    return (
      <ProviderDetails
        id={props.data.id}
        language={props.language}
        relationSections={[
          {
            id: "subjects-to-identities",
            title: "Subjects",
            content: (
              <IdentitySubjects
                language={props.language}
                identityId={props.data.id}
                providerIdentity
              />
            ),
          },
        ]}
      />
    );
  }

  return (
    <ParentComponent
      language={props.language}
      isServer={false}
      data={props.data}
      variant="admin-v2-form"
      subjectsToIdentities={({ data }) =>
        data && (
          <IdentitySubjects language={props.language} identityId={data.id} />
        )
      }
    />
  );
}
