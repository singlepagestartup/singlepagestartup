"use client";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { twMerge } from "tailwind-merge";
import {
  companyFields,
  type CompanyValues,
} from "../../../../ecommerce/store/shared/company";
import { useRef, useState } from "react";
import { Plus } from "lucide-react";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { useWorkspaceHistory } from "../../../useWorkspaceHistory";
import { Component as EcommerceModuleStore } from "../../../../ecommerce/store";
import { storeTitle } from "../../../../ecommerce/store/shared/sections";

import { StoreWorkspace } from "./StoreWorkspace";
import { storeData } from "../../../../ecommerce/store/shared/fixture";
import type {
  IStoreData,
  StorePage,
} from "../../../../ecommerce/store/shared/store";
import { variant, type IComponentProps, type ICompany } from "./interface";

const primary = twMerge(settingsFormStyles.primary, "px-4");

export function Component({
  language = "ru",
  companies,
  workflows,
  screen = "list",
  storeId,
}: IComponentProps) {
  const en = language === "en";
  const [list, setList] = useState(() => {
    if (
      !storeId ||
      !/^company-[0-9]+$/.test(storeId) ||
      companies.some((item) => item.id === storeId)
    )
      return companies;
    return [
      ...companies,
      {
        id: storeId,
        slug: storeId,
        title: storeTitle(storeId, en),
        productCount: 0,
        employeeCount: 1,
      },
    ];
  });
  const [stores, setStores] = useState<Record<string, IStoreData>>({});
  const [selected, select] = useState<ICompany | undefined>(
    screen !== "list" && screen !== "create"
      ? (list.find((item) => item.id === storeId) ?? list[0])
      : undefined,
  );
  const [location, setLocation] = useState<{ page: StorePage; id?: string }>({
    page: screen === "list" || screen === "create" ? "overview" : screen,
  });
  const [adding, setAdding] = useState(screen === "create");
  const trigger = useRef<HTMLButtonElement | null>(null);

  const title = en ? "Companies" : "Компании";
  const create = en ? "Create company" : "Создать компанию";
  function goBack() {
    select(undefined);
    setAdding(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }
  const record = useWorkspaceHistory(
    { store: selected?.id, location },
    (view) => {
      const company = list.find((item) => item.id === view.store);
      if (!company) return goBack();
      setLocation(view.location);
      setReturnId(company.id);
      setAdding(false);
      select(company);
    },
  );
  function openStore(company: ICompany, page: StorePage, id?: string) {
    if (
      company.id === selected?.id &&
      page === location.page &&
      id === location.id
    )
      return;
    const next = { page, id };
    record({ store: company.id, location: next });
    setLocation(next);
    setReturnId(company.id);
    select(company);
  }
  function createCompany(values: CompanyValues) {
    let index = list.length + 1;
    while (list.some((company) => company.id === "company-" + index)) index++;
    const item = {
      id: "company-" + index,
      slug: values.slug,
      title: values.title,
      productCount: 0,
      employeeCount: 1,
    };
    const data = storeData(item, workflows, language);
    setStores((previous) => ({
      ...previous,
      [item.id]: { ...data, ...companyFields(data, values) },
    }));
    setList([...list, item]);
    setAdding(false);
    openStore(item, "settings");
  }
  const [returnId, setReturnId] = useState<string | undefined>(selected?.id);
  return (
    <div data-module="rbac" data-model="widget" data-variant={variant}>
      {selected ? (
        <StoreWorkspace
          key={selected.id}
          data={stores[selected.id] ?? storeData(selected, workflows, language)}
          companies={list}
          primaryId={
            Object.values(stores).find((x) => x.variant === "primary")?.company
              .id
          }
          location={location}
          language={language}
          onNavigate={(page, id) => openStore(selected, page, id)}
          onChange={(next) => {
            setStores((old) => ({ ...old, [selected.id]: next }));
            setList((items) =>
              items.map((item) =>
                item.id === selected.id ? next.company : item,
              ),
            );
          }}
        />
      ) : adding ? (
        <WebsiteBuilderModuleWidget
          variant="content-ecommerce-default"
          title={create}
        >
          <EcommerceModuleStore
            variant="store-form"
            en={en}
            companies={list}
            primaryId={
              Object.values(stores).find((x) => x.variant === "primary")
                ?.company.id
            }
            onSave={createCompany}
            onCancel={goBack}
          />
        </WebsiteBuilderModuleWidget>
      ) : (
        <WebsiteBuilderModuleWidget
          variant="content-ecommerce-default"
          title={title}
          action={
            <button
              className={primary}
              ref={returnId ? undefined : trigger}
              type="button"
              onClick={() => {
                setReturnId(undefined);
                setAdding(true);
              }}
            >
              <Plus size={18} aria-hidden />
              {create}
            </button>
          }
        >
          <EcommerceModuleStore
            variant="store-list"
            en={en}
            list={list}
            trigger={trigger}
            returnId={returnId}
            onSelect={(company) => openStore(company, "overview")}
          />
        </WebsiteBuilderModuleWidget>
      )}
    </div>
  );
}
