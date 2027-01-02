import type { Ref } from "react";
import type { ICompany } from "../../shared/interface";
export const variant = "store-list" as const;
export interface IComponentProps {
  en: boolean;
  list: ICompany[];
  trigger?: Ref<HTMLButtonElement>;
  returnId?: string;
  onSelect: (company: ICompany) => void;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
