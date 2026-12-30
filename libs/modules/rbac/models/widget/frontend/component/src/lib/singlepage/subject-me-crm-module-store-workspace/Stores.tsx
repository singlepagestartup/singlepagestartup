"use client";

import { variant } from "./interface";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type { UseQueryResult } from "@tanstack/react-query";
import type { IStoreListItem } from "@sps/rbac/models/subject/sdk/model";
import { ChevronRight, Plus, Store } from "lucide-react";
import Link from "next/link";
import { memo } from "react";

import { secondaryClass, storeList } from "./primitives";
import { storeHref, workspaceHref } from "./view-model";

interface IStoresProps {
  language: string;
  subjectId: string;
}

interface IStoreRowProps {
  language: string;
  store: IStoreListItem;
}

const columns =
  "sm:grid-cols-[minmax(0,3fr)_minmax(5rem,1fr)_minmax(6rem,1fr)_1rem]";

const StoreRow = memo(function StoreRow({ store, language }: IStoreRowProps) {
  const ru = language === "ru";
  const productsId = `store-products-${store.id}`;
  const employeesId = `store-employees-${store.id}`;

  return (
    <li
      data-module="ecommerce"
      data-model="store"
      data-id={store.id}
      data-variant={variant}
    >
      <Link
        href={storeHref(language, store.slug)}
        aria-label={store.title}
        aria-describedby={`${productsId} ${employeesId}`}
        className={`${columns} group min-w-0 text-card-foreground hover:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring grid grid-cols-[auto_minmax(0,1fr)_1rem] items-center gap-x-4 gap-y-2 px-5 py-4 text-sm`}
      >
        <span className="col-span-2 flex min-w-0 items-center gap-3 sm:col-span-1">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted">
            <Store aria-hidden="true" className="size-5" />
          </span>
          <span className="grid min-w-0 gap-0.5">
            <span className="wrap-anywhere font-semibold">{store.title}</span>
            <span className="wrap-anywhere text-xs text-muted-foreground">
              {store.slug}
            </span>
          </span>
        </span>
        <span
          id={productsId}
          className="col-start-1 row-start-2 text-xs tabular-nums sm:col-start-2 sm:row-start-1 sm:text-end sm:text-sm"
        >
          <span className="text-muted-foreground sm:sr-only">
            {ru ? "Товары" : "Products"}{" "}
          </span>
          {store.productCount ?? "—"}
        </span>
        <span
          id={employeesId}
          className="col-start-2 row-start-2 text-xs tabular-nums sm:col-start-3 sm:row-start-1 sm:text-end sm:text-sm"
        >
          <span className="text-muted-foreground sm:sr-only">
            {ru ? "Сотрудники" : "Employees"}{" "}
          </span>
          {store.employeeCount ?? "—"}
        </span>
        <ChevronRight
          aria-hidden="true"
          className={`${storeList.arrow} col-start-3 row-start-1 sm:col-start-4`}
        />
      </Link>
    </li>
  );
});

export function Stores({ language, subjectId }: IStoresProps) {
  const stores = subjectApi.ecommerceModuleStoreFind({ id: subjectId });
  return <StoresView language={language} stores={stores} />;
}

interface IStoresViewProps extends Pick<IStoresProps, "language"> {
  stores: UseQueryResult<IStoreListItem[]>;
}

function StoresView({ language, stores }: IStoresViewProps) {
  const ru = language === "ru";

  return (
    <section
      className="grid min-w-0 gap-6"
      aria-labelledby="workspace-stores-title"
    >
      <header className="flex min-h-11 min-w-0 flex-wrap items-center justify-between gap-4">
        <h1
          id="workspace-stores-title"
          className="text-3xl font-semibold leading-9 tracking-tight text-foreground [overflow-wrap:anywhere]"
        >
          {ru ? "Компании" : "Companies"}
        </h1>
        <Link
          href={`${workspaceHref(language)}/new`}
          className="inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Plus aria-hidden="true" className="size-4.5" />
          {ru ? "Создать компанию" : "Create company"}
        </Link>
      </header>
      {stores.isPending && (
        <p
          role="status"
          className="rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground"
        >
          {ru ? "Загружаем компании…" : "Loading companies…"}
        </p>
      )}
      {stores.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 text-sm"
        >
          <span>
            {ru
              ? "Не удалось загрузить компании."
              : "Could not load companies."}
          </span>
          <button
            type="button"
            className={secondaryClass}
            onClick={() => void stores.refetch()}
          >
            {ru ? "Повторить" : "Retry"}
          </button>
        </div>
      )}
      {stores.isSuccess &&
        (stores.data.length ? (
          <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card">
            <div
              aria-hidden="true"
              className={`${columns} hidden items-center gap-x-4 border-b border-border bg-muted/40 px-5 py-3 text-xs font-medium text-muted-foreground sm:grid`}
            >
              <span>{ru ? "Компания" : "Company"}</span>
              <span className="text-end">{ru ? "Товары" : "Products"}</span>
              <span className="text-end">
                {ru ? "Сотрудники" : "Employees"}
              </span>
            </div>
            <ul
              className="divide-y divide-border"
              aria-labelledby="workspace-stores-title"
            >
              {stores.data.map((store) => (
                <StoreRow key={store.id} store={store} language={language} />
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
              {ru
                ? "У вас пока нет компаний."
                : "You do not have any companies yet."}
            </p>
            <p className="max-w-sm text-sm text-muted-foreground">
              {ru
                ? "Создайте компанию, чтобы вести задачи команды."
                : "Create a company to organise tasks for your team."}
            </p>
          </div>
        ))}
    </section>
  );
}
