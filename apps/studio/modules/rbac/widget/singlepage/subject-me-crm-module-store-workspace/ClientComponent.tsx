"use client";
import { useId, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, Plus, Store } from "lucide-react";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { Component as CrmModuleWidget } from "../../../../crm/widget";
import { variant, type IComponentProps, type ICompany } from "./interface";

const primary =
  "inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const back =
  "inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2";
const columns =
  "sm:grid-cols-[minmax(0,3fr)_minmax(5rem,1fr)_minmax(6rem,1fr)_1rem]";

export function Component({
  language = "ru",
  companies,
  workflows,
}: IComponentProps) {
  const en = language === "en";
  const [list, setList] = useState(companies);
  const [selected, select] = useState<ICompany>();
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const trigger = useRef<HTMLButtonElement | null>(null);
  const field = useId();
  const title = en ? "Companies" : "Компании";
  const create = en ? "Create company" : "Создать компанию";
  const products = en ? "Products" : "Товары";
  const employees = en ? "Employees" : "Сотрудники";
  function goBack() {
    select(undefined);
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
    const id = "company-" + (list.length + 1);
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
    select(item);
  }
  const [returnId, setReturnId] = useState<string>();
  return (
    <div data-module="rbac" data-model="widget" data-variant={variant}>
      {selected ? (
        <>
          <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8">
            <button type="button" className={back} autoFocus onClick={goBack}>
              <ArrowLeft size={16} aria-hidden />
              {title}
            </button>
          </div>
          <CrmModuleWidget
            key={selected.id}
            variant="workflow-workspace"
            fixture={{
              ...workflows,
              shops: [{ id: selected.id, title: selected.title }],
            }}
          />
        </>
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
                maxLength={140}
                className="min-h-12 min-w-0 rounded-xl border border-input bg-background px-3 focus-visible:outline-2 focus-visible:outline-offset-2"
                aria-invalid={!!error}
                aria-describedby={error ? field + "-error" : undefined}
                onChange={() => setError("")}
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
              <button className={primary} type="submit">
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
                  <li key={company.id}>
                    <button
                      type="button"
                      ref={returnId === company.id ? trigger : undefined}
                      onClick={() => {
                        setReturnId(company.id);
                        select(company);
                      }}
                      className={
                        columns +
                        " group grid w-full min-w-0 grid-cols-[auto_minmax(0,1fr)_1rem] items-center gap-x-4 gap-y-2 px-5 py-4 text-start text-sm hover:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                      }
                    >
                      <span className="col-span-2 flex min-w-0 items-center gap-3 sm:col-span-1">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted">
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
            <div
              role="status"
              className="grid justify-items-center gap-3 rounded-2xl border border-border bg-card px-5 py-12 text-center"
            >
              <Store aria-hidden className="text-muted-foreground" size={28} />
              <p className="font-semibold">
                {en
                  ? "You do not have any companies yet."
                  : "У вас пока нет компаний."}
              </p>
              <p className="max-w-sm text-sm text-muted-foreground">
                {en
                  ? "Create a company to organise tasks for your team."
                  : "Создайте компанию, чтобы вести задачи команды."}
              </p>
            </div>
          )}
        </WebsiteBuilderModuleWidget>
      )}
    </div>
  );
}
