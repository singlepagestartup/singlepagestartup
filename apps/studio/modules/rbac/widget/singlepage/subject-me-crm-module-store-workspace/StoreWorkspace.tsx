"use client";
import { useEffect, useRef } from "react";
import { StoreTab, StoreTabs } from "../shared/StoreTabs";
import { Component as EcommerceModuleStore } from "../../../../ecommerce/store";

import { StoreCatalog } from "./StoreCatalog";
import { StorePeopleAndOrders } from "./StorePeopleAndOrders";
import { StoreTasks } from "./StoreTasks";
import { companyFields } from "../../../../ecommerce/store/shared/company";
import {
  ensureChats,
  sections,
  type IStoreData,
  type IStoreProps,
  type StorePage,
} from "../../../../ecommerce/store/shared/store";
import { type ICompany } from "./interface";

interface IWorkspaceProps {
  data: IStoreData;
  language: "ru" | "en";
  location: { page: StorePage; id?: string };
  companies: ICompany[];
  primaryId?: string;
  onChange: (value: IStoreData) => void;
  onNavigate: (page: StorePage, id?: string) => void;
}
export function StoreWorkspace({
  data,
  language,
  location,
  companies,
  primaryId,
  onChange,
  onNavigate: navigate,
}: IWorkspaceProps) {
  const en = language === "en";
  const page = location.page;
  const section = sections[page];
  const root = useRef<HTMLDivElement>(null);
  const previous = useRef(location);
  useEffect(() => {
    if (previous.current === location) return;
    const taskId =
      previous.current.page === "taskDetail" && page === "tasks"
        ? previous.current.id
        : undefined;
    previous.current = location;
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
  }, [location, page]);
  function update(change: Partial<IStoreData>) {
    const next = { ...data, ...change };
    onChange({
      ...next,
      chats: ensureChats(next),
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
    companies,
    primaryId,
    en,
    navigate,
    update,
  };
  const activeDirectory = page.startsWith("categor")
    ? "categories"
    : page.startsWith("attributeKey")
      ? "attributeKeys"
      : page.startsWith("attribute")
        ? "attributes"
        : "products";
  const directories = [
    ["products", en ? "All offers" : "Все предложения"],
    ["categories", en ? "Categories" : "Категории"],
    ["attributeKeys", en ? "Attribute keys" : "Ключи атрибутов"],
    ["attributes", en ? "Attributes" : "Атрибуты"],
  ] as const;
  return (
    <div
      ref={root}
      data-store-id={data.company.id}
      data-store-page={page}
      className="mx-auto grid min-h-screen min-w-0 max-w-7xl content-start scroll-mt-20 gap-5 px-4 py-8 text-foreground sm:px-6 lg:px-8"
    >
      <EcommerceModuleStore
        variant="store-header"
        language={language}
        title={data.company.title}
        storeId={data.company.id}
        section={section}
        onNavigate={navigate}
      >
        {section === "products" && (
          <StoreTabs label={en ? "Store catalog" : "Каталог магазина"}>
            {directories.map(([key, name]) => (
              <StoreTab
                key={key}

                onClick={() => navigate(key)}
                aria-current={activeDirectory === key ? "page" : undefined}
              >
                {name}
              </StoreTab>
            ))}
          </StoreTabs>
        )}
      </EcommerceModuleStore>
      {section === "overview" ? (
        <EcommerceModuleStore {...props} variant="store-overview" />
      ) : section === "settings" ? (
        <EcommerceModuleStore
          en={props.en}
          data={data}
          companies={props.companies}
          primaryId={props.primaryId}
          onSave={(values) => props.update(companyFields(data, values))}
          variant="store-form"
        />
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
