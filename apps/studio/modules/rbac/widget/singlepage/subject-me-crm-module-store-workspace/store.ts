import type { WorkflowFixture } from "../../../../crm/shared/workflows";
import type { ICompany, StoreRole, StoreScreen } from "./interface";
import type { StoreSection } from "../shared/StoreHeader";

export interface IProduct {
  id: string;
  title: string;
  slug: string;
  type: "service" | "product";
  category: string;
  price: string;
  description: string;
  attribute?: string;
  photo?: string;
}
export type IOrderLine = Pick<IProduct, "id" | "price">;
export interface IStoreData {
  company: ICompany;
  adminTitle: string;
  translations: Record<
    string,
    { title?: string; description?: string; shortDescription?: string }
  >;
  variant: string;
  products: IProduct[];
  orderLines: Record<string, IOrderLine>;
  categories: string[];
  attributeKeys: string[];
  attributes: string[];
  assignments: { bank: string; work: string };
  crm: WorkflowFixture;
}

export type StorePage = Exclude<StoreScreen, "list" | "create">;
export const sections: Record<StorePage, Exclude<StoreSection, "wallets">> = {
  overview: "overview",
  products: "products",
  productCreate: "products",
  productDetail: "products",
  productEdit: "products",
  categories: "products",
  attributeKeys: "products",
  attributes: "products",
  orders: "orders",
  orderDetail: "orders",
  customers: "customers",
  customerDetail: "customers",
  employees: "employees",
  employeeCreate: "employees",
  employeeDetail: "employees",
  tasks: "tasks",
  taskCreate: "tasks",
  taskDetail: "tasks",
  funnels: "funnels",
  funnelCreate: "funnels",
  funnelEdit: "funnels",
  settings: "settings",
};

export interface IStoreProps {
  data: IStoreData;
  page: StorePage;
  id?: string;
  role: StoreRole;
  en: boolean;
  navigate: (page: StorePage, id?: string) => void;
  update: (change: Partial<IStoreData>) => void;
}

export function storeOrders(crm: WorkflowFixture) {
  const rows = crm.tasks.flatMap((task) =>
    task.order ? [{ ...task.order, task }] : [],
  );
  return [...new Map(rows.map((row) => [row.id, row])).values()];
}
export function price(value: string) {
  return new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    minimumFractionDigits: 0,
  }).format(Number(value.replace(",", ".")));
}
