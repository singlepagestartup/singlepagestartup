import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "find" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  billingModuleTransactionHref?: (id: string) => string;
  apiProps: {
    params: {
      filters: {
        and: [{ column: "executionId"; method: "eq"; value: string }];
      };
    };
  };
}
