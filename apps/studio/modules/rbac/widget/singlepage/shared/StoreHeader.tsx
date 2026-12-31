import {
  ArrowLeft,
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
import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";
import type { ReactNode } from "react";

const sections = [
  ["overview", "Обзор", "Overview", LayoutDashboard],
  ["products", "Товары", "Products", Package],
  ["orders", "Заказы", "Orders", ShoppingBag],
  ["customers", "Клиенты", "Customers", ContactRound],
  ["employees", "Сотрудники", "Employees", Users],
  ["tasks", "Задачи", "Tasks", Kanban],
  ["funnels", "Воронки", "Funnels", Workflow],
  ["wallets", "Счета", "Accounts", Wallet],
  ["settings", "Настройки", "Settings", Settings],
] as const;
export type StoreSection = (typeof sections)[number][0];
const prefix =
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
function story(section: StoreSection | "list") {
  if (section === "wallets") return prefix + "wallet-accounts--company";
  return (
    prefix +
    "crm-module-store-workspace--" +
    (section === "list" ? "default" : section)
  );
}

interface IStoreHeaderProps {
  language: "en" | "ru";
  title: string;
  storeId?: string;
  section: StoreSection;
  role?: "owner" | "manager" | "finance" | "employee" | "revoked";
  onNavigate?: (section: Exclude<StoreSection, "wallets"> | "list") => void;
  children?: ReactNode;
}
export function StoreHeader({
  language,
  title,
  storeId,
  section,
  role = "owner",
  onNavigate,
  children,
}: IStoreHeaderProps) {
  const en = language === "en";
  function rememberCompany() {
    if (!storeId || !/^company-[0-9]+$/.test(storeId)) return;
    try {
      sessionStorage.setItem("studio.store." + storeId, title);
    } catch {
      /* Storage is optional in Storybook. */
    }
  }
  function destination(target: StoreSection | "list") {
    const args: string[] = [];
    if (en) args.push("language:en");
    if (
      storeId &&
      storeId !== "forma" &&
      /^(prisma|company-[0-9]+)$/.test(storeId)
    ) {
      args.push("storeId:" + storeId);
      if (target === "wallets") args.push("empty:true");
    }
    if (role !== "owner") args.push("role:" + role);
    return (
      story(target) +
      (args.length ? "&args=" + encodeURIComponent(args.join(";")) : "")
    );
  }
  const allowed = sections.filter(([key]) => {
    if (key === "settings") return role === "owner";
    if (key === "products" || key === "wallets") return true;
    if (key === "tasks") return role !== "revoked";
    return role !== "employee" && role !== "revoked";
  });
  const back = (
    <>
      <ArrowLeft aria-hidden size={16} />
      {en ? "Companies" : "Компании"}
    </>
  );
  const label = en ? "Store sections" : "Разделы магазина";
  return (
    <header className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 px-5 py-6 sm:px-6 sm:py-8">
        <h1
          tabIndex={-1}
          className="text-3xl font-semibold leading-9 tracking-tight text-foreground [overflow-wrap:anywhere] focus:outline-none"
        >
          {title}
        </h1>
        {onNavigate ? (
          <button
            type="button"
            className={styles.plain}
            onClick={() => onNavigate("list")}
          >
            {back}
          </button>
        ) : (
          <a className={styles.plain} target="_top" href={destination("list")}>
            {back}
          </a>
        )}
      </div>
      <nav aria-label={label} className="border-t border-border">
        <div className="hidden flex-wrap gap-x-5 px-6 md:flex">
          {allowed.map(([key, ru, english, Icon]) => (
            <a
              key={key}
              href={destination(key)}
              target="_top"
              aria-current={section === key ? "page" : undefined}
              onClick={(event) => {
                if (key === "wallets") rememberCompany();
                if (
                  !onNavigate ||
                  key === "wallets" ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                event.preventDefault();
                onNavigate(key);
              }}
              className="inline-flex min-h-11 items-center gap-2 border-b-2 border-transparent px-1 py-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-[current=page]:border-primary aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
            >
              <Icon aria-hidden size={16} />
              {en ? english : ru}
            </a>
          ))}
        </div>
        <div className="px-5 py-3 md:hidden">
          <select
            className={styles.field}
            aria-label={label}
            value={section}
            onChange={(event) => {
              const item = allowed.find(
                ([key]) => key === event.currentTarget.value,
              );
              if (!item) return;
              const [key] = item;
              if (onNavigate && key !== "wallets") onNavigate(key);
              else {
                if (key === "wallets") rememberCompany();
                window.open(destination(key), "_top");
              }
            }}
          >
            {allowed.map(([key, ru, english]) => (
              <option key={key} value={key}>
                {en ? english : ru}
              </option>
            ))}
          </select>
        </div>
      </nav>
      {children}
    </header>
  );
}
