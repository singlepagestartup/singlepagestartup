import { AuthenticationPresentation } from "../../authentication/split/Component";
import content from "./content.json";
import type { IComponentProps } from "./interface";
export function Component(props: IComponentProps = {}) {
  return (
    <AuthenticationPresentation
      variant="content-registration-split"
      content={content}
      media="stack"
      asideIcon="shield-check"
    >
      {props.children}
    </AuthenticationPresentation>
  );
}
