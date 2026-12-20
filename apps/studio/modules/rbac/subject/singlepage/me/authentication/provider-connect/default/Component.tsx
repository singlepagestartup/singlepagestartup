import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IProviderConnectProps } from "./interface";

export function Component(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      onComplete={props.onComplete}
      onCancel={props.onCancel}
      provider={props.provider}
      account={props.account}
      access={props.access}
      verifyGoogleEmail={props.verifyGoogleEmail}
      signInHref={props.signInHref}
      recoveryHref={props.recoveryHref}
    />
  );
}
