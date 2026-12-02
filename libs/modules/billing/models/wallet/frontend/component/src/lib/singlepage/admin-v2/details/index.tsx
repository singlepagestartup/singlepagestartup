import { Provider } from "@sps/billing/models/wallet/sdk/client";
import { Component as Reader } from "@sps/shared-frontend-components/singlepage/reader";
import { z } from "zod";
import { Component as ClientReader } from "./client";
import { Component as View } from "./Component";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  if (!z.uuid().safeParse(props.walletId).success) {
    return (
      <View
        language={props.language}
        variant={props.variant}
        isServer={props.isServer}
        walletId={props.walletId}
        busy={false}
        error={false}
        invalidId
      />
    );
  }

  return (
    <Reader
      Provider={Provider}
      Component={ClientReader}
      componentProps={{
        variant: props.variant,
        language: props.language,
        isServer: false,
        walletId: props.walletId,
      }}
    />
  );
}
