import type { WorkflowFixture } from "../../../../crm/shared/workflows";
export interface ICompany {
  id: string;
  title: string;
  slug: string;
  productCount: number;
  employeeCount: number;
}
export const variant = "subject-me-crm-module-store-workspace" as const;
export interface IComponentProps {
  variant?: typeof variant;
  language?: "en" | "ru";
  companies: ICompany[];
  workflows: WorkflowFixture;
}
export interface IComponentPropsExtended extends IComponentProps {}
