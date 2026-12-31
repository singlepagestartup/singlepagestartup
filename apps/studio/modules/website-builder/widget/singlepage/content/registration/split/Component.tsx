import { AuthenticationPresentation } from "../../authentication/split/Component";
import englishContent from "./content.en.json";
import content from "./content.json";
import type { IComponentProps } from "./interface";
export function Component(props: IComponentProps = {}) {
  return (
    <AuthenticationPresentation
      variant="content-registration-split"
      content={props.language === "en" ? englishContent : content}
      media="stack"
      asideIcon="shield-check"
    >
      {props.children}
    </AuthenticationPresentation>
  );
}
