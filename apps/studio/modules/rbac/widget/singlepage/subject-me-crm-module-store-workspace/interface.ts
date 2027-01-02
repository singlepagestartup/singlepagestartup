import type { WorkflowFixture } from "../../../../crm/shared/workflows";
import type {
  ICompany,
  StoreScreen,
} from "../../../../ecommerce/store/shared/interface";
export type {
  ICompany,
  StoreScreen,
} from "../../../../ecommerce/store/shared/interface";
export const variant = "subject-me-crm-module-store-workspace" as const;
export interface IComponentProps {
  variant?: typeof variant;
  language?: "en" | "ru";
  screen?: StoreScreen;
  storeId?: string;
  companies: ICompany[];
  workflows: WorkflowFixture;
}
export interface IComponentPropsExtended extends IComponentProps {}
