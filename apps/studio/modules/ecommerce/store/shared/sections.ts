import {
  ContactRound,
  Kanban,
  LayoutDashboard,
  Package,
  Settings,
  ShoppingBag,
  Users,
  Wallet,
  Workflow,
} from "lucide-react";
export const sections = [
  ["overview", "Обзор", "Overview", LayoutDashboard],
  ["products", "Предложения", "Offers", Package],
  ["orders", "Заказы", "Orders", ShoppingBag],
  ["customers", "Клиенты", "Customers", ContactRound],
  ["employees", "Сотрудники", "Employees", Users],
  ["tasks", "Задачи", "Tasks", Kanban],
  ["funnels", "Воронки", "Funnels", Workflow],
  ["wallets", "Счета", "Accounts", Wallet],
  ["settings", "Настройки", "Settings", Settings],
] as const;
export type StoreSection = (typeof sections)[number][0];
export const prefix =
  "/?path=/story/modules-host-models-page-singlepage-rbac-module-subject-me-";
export function storeTitle(storeId: string | undefined, en: boolean) {
  if (storeId === "prisma") return en ? "Prisma Studio" : "Студия «Призма»";
  if (storeId && /^company-[0-9]+$/.test(storeId)) {
    try {
      const saved = sessionStorage.getItem("studio.store." + storeId);
      if (saved) return saved.slice(0, 180);
    } catch {
      // Some embedded previews block storage.
    }
    return en ? "New company" : "Новая компания";
  }
  return en ? "North Workshop" : "Мастерская Север";
}
