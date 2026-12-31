"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Kanban, Package, ShoppingBag } from "lucide-react";
import { StoreHeader } from "../shared/StoreHeader";
import { StoreCatalog } from "./StoreCatalog";
import { StorePeopleAndOrders } from "./StorePeopleAndOrders";
import { StoreTasks } from "./StoreTasks";
import { StoreSettings } from "./StoreSettings";
import {
  sections,
  storeOrders,
  type IStoreData,
  type IStoreProps,
  type StorePage,
} from "./store";
import { variant, type StoreRole } from "./interface";

function Overview({
  data,
  en,
  navigate,
  restrictedTotal,
}: IStoreProps & { restrictedTotal?: boolean }) {
  const totals = [
    [
      "products",
      en ? "Products" : "Товары",
      data.products.length,
      Package,
      "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
    ],
    [
      "orders",
      en ? "Orders" : "Заказы",
      storeOrders(data.crm).length,
      ShoppingBag,
      "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
    ],
    [
      "tasks",
      en ? "Tasks" : "Задачи",
      data.crm.tasks.length,
      Kanban,
      "bg-primary/25 text-foreground",
    ],
  ] as const;
  return (
    <section
      aria-label={en ? "Store totals" : "Показатели магазина"}
      className="grid min-w-0 gap-3 sm:grid-cols-3 sm:gap-4"
    >
      {totals.map(([key, label, total, Icon, color]) => (
        <button
          key={key}
          type="button"
          className="group grid min-w-0 cursor-pointer gap-5 rounded-2xl border border-border bg-card p-5 text-start text-card-foreground transition-[border-color,box-shadow] duration-150 hover:border-foreground/30 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none sm:gap-6 sm:p-6"
          onClick={() => navigate(key)}
        >
          <span className="flex items-center gap-2.5 text-sm font-semibold">
            <span
              className={
                "grid size-9 shrink-0 place-items-center rounded-xl " + color
              }
            >
              <Icon aria-hidden size={18} />
            </span>
            <span className="flex-1">{label}</span>
            <ArrowUpRight
              aria-hidden
              size={16}
              className="text-muted-foreground group-hover:text-foreground"
            />
          </span>
          {key === "orders" && restrictedTotal ? (
            <span role="alert" className="text-sm text-muted-foreground">
              {en
                ? "You don’t have access to this total."
                : "У вас нет доступа к этому показателю."}
            </span>
          ) : (
            <span className="text-4xl font-semibold tracking-tight tabular-nums">
              {total}
            </span>
          )}
        </button>
      ))}
    </section>
  );
}

function availablePage(page: StorePage, role: StoreRole): StorePage {
  if (role === "owner") return page;
  if (role === "revoked") return "products";
  if (role === "employee" && !["tasks", "products"].includes(sections[page]))
    return "products";
  if (page === "productEdit" || page === "productCreate" || page === "settings")
    return "products";
  if (page === "employeeCreate") return "employees";
  if (page === "funnelCreate" || page === "funnelEdit") return "funnels";
  return page;
}

interface IWorkspaceProps {
  data: IStoreData;
  language: "ru" | "en";
  initialPage: StorePage;
  role: StoreRole;
  restrictedTotal?: boolean;
  onChange: (value: IStoreData) => void;
  onBack: () => void;
}
export function StoreWorkspace({
  data,
  language,
  initialPage,
  role,
  restrictedTotal,
  onChange,
  onBack,
}: IWorkspaceProps) {
  const en = language === "en";
  const [location, setLocation] = useState<{ page: StorePage; id?: string }>({
    page: initialPage,
  });
  const page = availablePage(location.page, role);
  const section = sections[page];
  const root = useRef<HTMLDivElement>(null);
  const taskToFocus = useRef<string>(undefined);
  const moved = useRef(false);
  function navigate(next: StorePage, id?: string) {
    if (page === "taskDetail" && next === "tasks")
      taskToFocus.current = location.id;
    moved.current = true;
    setLocation({ page: next, id });
  }
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    const taskId = taskToFocus.current;
    taskToFocus.current = undefined;
    const task =
      taskId &&
      Array.from(
        root.current?.querySelectorAll<HTMLElement>("[data-task-link]") ?? [],
      ).find((x) => x.dataset.taskLink === taskId);
    if (task) {
      task.focus();
      return;
    }
    const heading =
      root.current?.querySelector<HTMLElement>("h2") ??
      root.current?.querySelector<HTMLElement>("h1");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      root.current?.scrollIntoView({ block: "start" });
    }
  }, [location]);
  function update(change: Partial<IStoreData>) {
    const next = { ...data, ...change };
    onChange({
      ...next,
      company: {
        ...next.company,
        productCount: next.products.length,
        employeeCount: next.crm.people.length,
      },
    });
  }
  const props: IStoreProps = {
    data,
    page,
    id: location.id,
    role,
    en,
    navigate,
    update,
  };
  const directories = [
    ["products", en ? "All products" : "Все товары"],
    ["categories", en ? "Categories" : "Категории"],
    ["attributeKeys", en ? "Attribute keys" : "Ключи атрибутов"],
    ["attributes", en ? "Attributes" : "Атрибуты"],
  ] as const;
  return (
    <div
      ref={root}
      data-module="ecommerce"
      data-model="store"
      data-id={data.company.id}
      data-variant={variant}
      data-store-page={page}
      className="mx-auto grid min-h-screen min-w-0 max-w-7xl content-start scroll-mt-20 gap-5 px-4 py-8 text-foreground sm:px-6 lg:px-8"
    >
      <StoreHeader
        language={language}
        title={data.company.title}
        storeId={data.company.id}
        role={role}
        section={section}
        onNavigate={(key) => (key === "list" ? onBack() : navigate(key))}
      >
        {section === "products" && role !== "revoked" && (
          <nav
            aria-label={en ? "Store catalog" : "Каталог магазина"}
            className="flex flex-wrap gap-1 border-t border-border px-3 py-2 sm:px-6"
          >
            {directories.map(([key, name]) => (
              <button
                key={key}
                type="button"
                onClick={() => navigate(key)}
                aria-current={
                  page === key ||
                  (key === "products" && page.startsWith("product"))
                    ? "page"
                    : undefined
                }
                className="min-h-10 cursor-pointer rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:bg-muted aria-[current=page]:text-foreground"
              >
                {name}
              </button>
            ))}
          </nav>
        )}
      </StoreHeader>
      {section === "overview" ? (
        <Overview {...props} restrictedTotal={restrictedTotal} />
      ) : section === "settings" ? (
        <StoreSettings {...props} />
      ) : section === "products" ? (
        <StoreCatalog key={page} {...props} />
      ) : section === "tasks" || section === "funnels" ? (
        <StoreTasks {...props} />
      ) : (
        <StorePeopleAndOrders key={page} {...props} />
      )}
    </div>
  );
}
