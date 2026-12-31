"use client";
import { TableEmptyState } from "@sps/shared-ui-shadcn/table";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { twMerge } from "tailwind-merge";
import { useId, useRef, useState } from "react";
import { ChevronRight, Plus, Store } from "lucide-react";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { storeTitle } from "../shared/StoreHeader";
import { StoreWorkspace } from "./StoreWorkspace";
import { storeData } from "./fixture";
import type { IStoreData, StorePage } from "./store";
import { variant, type IComponentProps, type ICompany } from "./interface";

const primary = twMerge(settingsFormStyles.primary, "px-4");
const back = settingsFormStyles.plain;
const columns =
  "sm:grid-cols-[minmax(0,3fr)_minmax(5rem,1fr)_minmax(6rem,1fr)_1rem]";

export function Component({
  language = "ru",
  companies,
  workflows,
  screen = "list",
  storeId,
  role = "owner",
  restrictedTotal,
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
  const [page, setPage] = useState<StorePage>(
    screen === "list" || screen === "create" ? "overview" : screen,
  );
  const [adding, setAdding] = useState(screen === "create");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const trigger = useRef<HTMLButtonElement | null>(null);
  const field = useId();
  const title = en ? "Companies" : "Компании";
  const create = en ? "Create company" : "Создать компанию";
  const products = en ? "Products" : "Товары";
  const employees = en ? "Employees" : "Сотрудники";
  function goBack() {
    select(undefined);
    setName("");
    setAdding(false);
    setError("");
    requestAnimationFrame(() => trigger.current?.focus());
  }
  function createCompany(data: FormData) {
    const name = String(data.get("name") ?? "").trim();
    if (!name) {
      setError(en ? "Enter a company name." : "Введите название компании.");
      return;
    }
    if (
      list.some((x) => x.title.toLocaleLowerCase() === name.toLocaleLowerCase())
    ) {
      setError(
        en
          ? "A company with this name already exists."
          : "Компания с таким названием уже есть.",
      );
      return;
    }
    let index = list.length + 1;
    while (list.some((company) => company.id === "company-" + index)) index++;
    const id = "company-" + index;
    const item = {
      id,
      title: name,
      slug: id,
      productCount: 0,
      employeeCount: 1,
    };
    setError("");
    setList([...list, item]);
    setAdding(false);
    setReturnId(id);
    setName("");
    setPage("settings");
    select(item);
  }
  const [returnId, setReturnId] = useState<string | undefined>(selected?.id);
  return (
    <div data-module="rbac" data-model="widget" data-variant={variant}>
      {selected ? (
        <StoreWorkspace
          key={selected.id}
          data={stores[selected.id] ?? storeData(selected, workflows, language)}
          role={
            companies.some((company) => company.id === selected.id)
              ? role
              : "owner"
          }
          restrictedTotal={restrictedTotal}
          initialPage={page}
          language={language}
          onBack={goBack}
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
          <form
            className="grid max-w-xl gap-5 rounded-2xl border border-border bg-card p-5"
            onSubmit={(e) => {
              e.preventDefault();
              createCompany(new FormData(e.currentTarget));
            }}
          >
            <div className="grid gap-2">
              <label className="text-sm font-medium" htmlFor={field}>
                {en ? "Company name" : "Название компании"}
              </label>
              <input
                id={field}
                autoFocus
                name="name"
                maxLength={180}
                value={name}
                className="min-h-12 min-w-0 rounded-xl border border-input bg-background px-3 focus-visible:outline-2 focus-visible:outline-offset-2"
                aria-invalid={!!error}
                aria-describedby={error ? field + "-error" : undefined}
                onChange={(event) => {
                  setName(event.currentTarget.value);
                  setError("");
                }}
              />
              {error && (
                <p
                  role="alert"
                  id={field + "-error"}
                  className="text-sm text-destructive"
                >
                  {error}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-3">
              <button className={primary} type="submit" disabled={!name.trim()}>
                {create}
              </button>
              <button className={back} type="button" onClick={goBack}>
                {en ? "Cancel" : "Отмена"}
              </button>
            </div>
          </form>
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
          {list.length ? (
            <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card">
              <div
                aria-hidden
                className={
                  columns +
                  " hidden items-center gap-x-4 border-b border-border bg-muted/40 px-5 py-3 text-xs font-medium text-muted-foreground sm:grid"
                }
              >
                <span>{en ? "Company" : "Компания"}</span>
                <span className="text-end">{products}</span>
                <span className="text-end">{employees}</span>
                <span />
              </div>
              <ul className="divide-y divide-border" aria-label={title}>
                {list.map((company) => (
                  <li
                    key={company.id}
                    data-module="ecommerce"
                    data-model="store"
                    data-id={company.id}
                    data-variant={variant}
                  >
                    <button
                      type="button"
                      ref={returnId === company.id ? trigger : undefined}
                      onClick={() => {
                        setReturnId(company.id);
                        setPage("overview");
                        select(company);
                      }}
                      className={
                        columns +
                        " group grid w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_1rem] items-center gap-x-4 gap-y-2 px-5 py-4 text-start text-sm transition-colors hover:bg-muted/60 active:bg-muted motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                      }
                    >
                      <span className="col-span-2 flex min-w-0 items-center gap-3 sm:col-span-1">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
                          <Store aria-hidden size={20} />
                        </span>
                        <span className="grid min-w-0 gap-0.5">
                          <span className="font-semibold [overflow-wrap:anywhere]">
                            {company.title}
                          </span>
                          <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                            {company.slug}
                          </span>
                        </span>
                      </span>
                      <span className="col-start-1 row-start-2 text-xs tabular-nums sm:col-start-2 sm:row-start-1 sm:text-end sm:text-sm">
                        <span className="text-muted-foreground sm:sr-only">
                          {products}{" "}
                        </span>
                        {company.productCount}
                      </span>
                      <span className="col-start-2 row-start-2 text-xs tabular-nums sm:col-start-3 sm:row-start-1 sm:text-end sm:text-sm">
                        <span className="text-muted-foreground sm:sr-only">
                          {employees}{" "}
                        </span>
                        {company.employeeCount}
                      </span>
                      <ChevronRight
                        className="col-start-3 row-start-1 text-muted-foreground group-hover:text-foreground sm:col-start-4"
                        size={16}
                        aria-hidden
                      />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <TableEmptyState
              icon={<Store />}
              title={
                en
                  ? "You do not have any companies yet."
                  : "У вас пока нет компаний."
              }
              description={
                en
                  ? "Create a company to organise tasks for your team."
                  : "Создайте компанию, чтобы вести задачи команды."
              }
            />
          )}
        </WebsiteBuilderModuleWidget>
      )}
    </div>
  );
}
