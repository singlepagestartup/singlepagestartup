import { Component as Website } from "../website/ClientComponent";
import type { IComponentProps } from "./interface";
import {
  HostRecordPreview,
  HostStudioProvider,
} from "../../../page/singlepage/composition/HostRecords/index";
export type { IHostLayoutDefaultProps } from "./interface";

export function HostLayoutDefault({
  variant = "default",
  id,
  state,
  initialState,
  ...props
}: IComponentProps = {}) {
  if (!id)
    return (
      <Website
        variant={variant}
        children={props.children}
        language={props.language}
        activeHref={props.activeHref}
        footer={props.footer}
        signedIn={props.signedIn}
        subjectAccount={props.subjectAccount}
        cartButton={props.cartButton}
        cartDrawer={props.cartDrawer}
        cartCount={props.cartCount}
        initialCartItems={props.initialCartItems}
      />
    );
  return (
    <HostStudioProvider
      state={state}
      initialState={initialState}
      onStateChange={props.onStateChange}
    >
      <HostRecordPreview variant={variant} model="layout" id={id} />
    </HostStudioProvider>
  );
}
