import type { IComponentProps } from "../interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(
  props: Pick<
    IComponentProps,
    "language" | "billingModuleWalletHref" | "storeWalletAssignmentsHref"
  >,
) {
  return (
    <ClientComponent
      language={props.language}
      billingModuleWalletHref={props.billingModuleWalletHref}
      storeWalletAssignmentsHref={props.storeWalletAssignmentsHref}
    />
  );
}
