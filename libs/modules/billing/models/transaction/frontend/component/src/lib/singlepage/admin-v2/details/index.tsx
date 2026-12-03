import { Provider } from "@sps/billing/models/transaction/sdk/client";
import { Component as Reader } from "@sps/shared-frontend-components/singlepage/reader";
import { z } from "zod";
import { Component as ClientReader } from "./client";
import { Component as View } from "./Component";
import type { IComponentProps } from "./interface";

export function Component(props: IComponentProps) {
  if (!z.guid().safeParse(props.transactionId).success) {
    return (
      <View
        language={props.language}
        variant={props.variant}
        isServer={props.isServer}
        transactionId={props.transactionId}
        transactionListHref={props.transactionListHref}
        status="error"
        invalidId
      />
    );
  }

  return (
    <Reader
      key={props.transactionId}
      Provider={Provider}
      Component={ClientReader}
      componentProps={{
        variant: props.variant,
        language: props.language,
        isServer: false,
        transactionId: props.transactionId,
        transactionListHref: props.transactionListHref,
      }}
    />
  );
}
