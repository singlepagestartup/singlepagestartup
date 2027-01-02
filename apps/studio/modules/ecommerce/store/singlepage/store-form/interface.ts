import type { IStoreData } from "../../shared/store";
import type { CompanyValues } from "../../shared/company";
import type { ICompany } from "../../shared/interface";
export const variant = "store-form" as const;
export interface IComponentProps {
  en: boolean;
  data?: IStoreData;
  companies: ICompany[];
  primaryId?: string;
  onSave: (v: CompanyValues) => void;
  onCancel?: () => void;

  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
