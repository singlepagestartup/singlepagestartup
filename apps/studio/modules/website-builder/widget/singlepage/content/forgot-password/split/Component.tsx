import { AuthenticationPresentation } from "../../authentication/split/Component";
import type { IComponentProps } from "./interface";
export function Component(props: IComponentProps = {}) {
  return (
    <AuthenticationPresentation variant="content-forgot-password-split">
      {props.children}
    </AuthenticationPresentation>
  );
}
