import type { WorkflowFixture } from "../../../../crm/shared/workflows";
export type StoreScreen =
  | "list"
  | "create"
  | "overview"
  | "products"
  | "productCreate"
  | "productDetail"
  | "productEdit"
  | "categories"
  | "attributeKeys"
  | "attributes"
  | "orders"
  | "orderDetail"
  | "customers"
  | "customerDetail"
  | "employees"
  | "employeeCreate"
  | "employeeDetail"
  | "tasks"
  | "taskCreate"
  | "taskDetail"
  | "funnels"
  | "funnelCreate"
  | "funnelEdit"
  | "settings";
export type StoreRole =
  "owner" | "manager" | "finance" | "employee" | "revoked";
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
  screen?: StoreScreen;
  storeId?: string;
  role?: StoreRole;
  restrictedTotal?: boolean;
  companies: ICompany[];
  workflows: WorkflowFixture;
}
export interface IComponentPropsExtended extends IComponentProps {}
