import { ISpsComponentBase } from "@sps/ui-adapter";

export interface IComponentProps extends ISpsComponentBase {
  url: string;
  executionListHref?: string;
  isExecutionActive?: boolean;
}

export interface IComponentPropsExtended extends IComponentProps {}
