import type { Payment, Status } from "./order";
import type {
  WorkflowTask,
  WorkflowFixture,
} from "../../../crm/shared/workflows";
import type { ICompany, StoreScreen } from "./interface";
import type { StoreSection } from "./sections";

import type { Offer, Category, Attribute, AttributeKey } from "./catalog";
export interface IOrderLine {
  id: string;
  price: string;
  currency: string;
  title: string;
  photo?: string;
  description: string;
  quantity: number;
  sku: string;
}
export type IProduct = Offer;
export interface IStoreData {
  company: ICompany;
  adminTitle: string;
  translations: Record<
    string,
    { title?: string; description?: string; shortDescription?: string }
  >;
  variant: string;
  products: IProduct[];
  orders: {
    id: string;
    title: string;
    state: Status;
    payment?: Payment;
    date: string;
    customer: string;
    workflowId: string;
    items: IOrderLine[];
  }[];
  chats: Record<string, StoreChatData>;
  categories: Category[];
  attributeKeys: AttributeKey[];
  attributes: Attribute[];
  assignments: { bank: string; work: string };
  hasUsdRevenueBank: boolean;
  crm: WorkflowFixture;
}

export type StorePage = Exclude<StoreScreen, "list" | "create">;
export const sections: Record<StorePage, Exclude<StoreSection, "wallets">> = {
  overview: "overview",
  products: "products",
  productCreate: "products",
  productDetail: "products",
  productEdit: "products",
  categoryDetail: "products",
  categoryEdit: "products",
  categories: "products",
  attributeKeyDetail: "products",
  attributeKeyEdit: "products",
  attributeKeys: "products",
  attributeDetail: "products",
  attributeEdit: "products",
  attributes: "products",
  orders: "orders",
  orderDetail: "orders",
  customers: "customers",
  customerDetail: "customers",
  employeeEdit: "employees",
  employees: "employees",
  employeeCreate: "employees",
  employeeDetail: "employees",
  taskEdit: "tasks",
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
  companies: ICompany[];
  primaryId?: string;
  en: boolean;
  navigate: (page: StorePage, id?: string) => void;
  update: (change: Partial<IStoreData>) => void;
}

export type StoreChatData = {
  id: string;
  memberId: string;
  messages: NonNullable<WorkflowTask["messages"]>;
};

// Include the store and record type so even identical IDs never share a thread.
export const chatId = (
  companyId: string,
  kind: "employee" | "order",
  id: string,
) => [companyId, kind, id].join(":");
export function ensureChats(store: IStoreData) {
  const chats = { ...store.chats };
  function add(kind: "employee" | "order", id: string, memberId: string) {
    const key = chatId(store.company.id, kind, id);
    chats[key] ??= { id: key, memberId, messages: [] };
  }
  for (const order of store.orders) add("order", order.id, order.customer);
  for (const person of store.crm.people) add("employee", person.id, person.id);
  return chats;
}
