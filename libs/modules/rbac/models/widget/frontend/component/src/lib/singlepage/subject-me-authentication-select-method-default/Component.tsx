import { AuthenticationPresentation } from "../AuthenticationPresentation";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import type { IComponentPropsExtended } from "./interface";
export function Component(props: IComponentPropsExtended) {
  return (
    <AuthenticationPresentation widget={props}>
      <Subject
        language={props.language}
        isServer={props.isServer}
        variant="authentication-email-and-password-form-default"
        mode="authentication"
      />
    </AuthenticationPresentation>
  );
}
