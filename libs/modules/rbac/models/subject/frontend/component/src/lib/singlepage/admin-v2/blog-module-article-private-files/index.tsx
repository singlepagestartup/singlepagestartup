import { Provider } from "@sps/rbac/models/subject/sdk/client";
import { Component as Reader } from "@sps/shared-frontend-components/singlepage/reader";
import type { IComponentProps } from "./interface";
import { Client } from "./client";

export function Component(props: IComponentProps) {
  return (
    <Reader Component={Client} Provider={Provider} componentProps={props} />
  );
}
