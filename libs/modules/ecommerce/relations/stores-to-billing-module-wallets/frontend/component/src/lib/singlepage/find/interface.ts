import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "find" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  apiProps: {
    params: {
      filters: {
        and: [{ column: "storeId"; method: "eq"; value: string }];
      };
    };
  };
}

export interface IStoreWalletsProps {
  storeId: string;
  storeSlug?: string;
  language: string;
}
