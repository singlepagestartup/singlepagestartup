import { Provider } from "@sps/billing/models/wallet/sdk/client";
import { getAdminRoutePath } from "@sps/shared-frontend-client-utils";
import { Component as Reader } from "@sps/shared-frontend-components/singlepage/reader";
import { Component as ClientReader } from "./client";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  if (getAdminRoutePath(props.url) !== "/billing/wallet") {
    return null;
  }

  return (
    <Reader
      Provider={Provider}
      Component={ClientReader}
      componentProps={{
        variant: props.variant,
        language: props.language,
        isServer: false,
        url: props.url,
      }}
    />
  );
}
