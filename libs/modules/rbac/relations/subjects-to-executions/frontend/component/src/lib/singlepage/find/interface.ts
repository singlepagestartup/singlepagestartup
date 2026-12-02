import type { ISpsComponentBase } from "@sps/ui-adapter";

export const variant = "find" as const;

export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  isServer: false;
  show: "execution" | "subject";
  apiProps: {
    params: {
      filters: {
        and: [
          { column: "executionId" | "subjectId"; method: "eq"; value: string },
        ];
      };
    };
  };
}

export interface ISubjectExecutionsProps {
  subjectId: string;
  language: string;
}
