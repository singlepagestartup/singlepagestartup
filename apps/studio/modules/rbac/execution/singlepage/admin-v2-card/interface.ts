import type { IRecord } from "../admin-v2-table/interface";

export const variant = "admin-v2-card";
export interface IComponentProps {
  variant?: typeof variant;
  id?: string;
  data?: IRecord;
  className?: string;
}
export interface IComponentPropsExtended extends IComponentProps {}
