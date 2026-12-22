import { ISpsComponentBase } from "@sps/ui-adapter";
import type { ReadyState } from "react-use-websocket";

export interface IComponentProps extends ISpsComponentBase {}

export interface IComponentPropsExtended extends IComponentProps {}

export interface IConnectionStatusProps {
  language: string;
  readyState: ReadyState;
  delayed: boolean;
}
