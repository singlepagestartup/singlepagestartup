import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "find" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  apiProps: {
    params: {
      filters: {
        and: [{ column: "subjectId"; method: "eq"; value: string }];
      };
    };
  };
}

export interface ISubjectWalletsProps {
  subjectId: string;
  language: string;
}
