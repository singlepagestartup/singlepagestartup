"use client";

import { Skeleton } from "@sps/shared-ui-shadcn/skeleton";
import { storeMembership } from "../subject/me/ecommerce-module/store/store-membership";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import { ArrowUpRight, Kanban, Package, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { storeList } from "../subject-me-crm-module-store-workspace/primitives";
import { taskHref } from "../subject-me-crm-module-store-workspace/view-model";
import {
  StoreSection,
  type IStoreSectionContentProps,
} from "../subject/me/ecommerce-module/store/StoreSection";
import { storeSectionHref } from "../subject/me/ecommerce-module/store/paths";

interface IStoreMetricProps {
  section: "products" | "orders" | "tasks";
  language: string;
  storeSlug: string;
  storeId: string;
  label: string;
  Icon: typeof Package;
  color: string;
  children: React.ReactNode;
}

function StoreMetric({
  section,
  language,
  storeSlug,
  storeId,
  label,
  Icon,
  color,
  children,
}: IStoreMetricProps) {
  const id = `store-${storeId}-${section}`;
  return (
    <div className={`${storeList.row} relative grid gap-5 p-5 sm:gap-6 sm:p-6`}>
      <Link
        className="flex min-w-0 items-center gap-2.5 after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-ring"
        href={storeSectionHref(language, storeSlug, section)}
        aria-labelledby={`${id}-title ${id}-count`}
      >
        <span
          className={`grid size-9 shrink-0 place-items-center rounded-xl ${color}`}
        >
          <Icon aria-hidden="true" className="size-[18px]" />
        </span>
        <span id={`${id}-title`} className="flex-1 text-sm font-semibold">
          {label}
        </span>
        <ArrowUpRight aria-hidden="true" className={storeList.arrow} />
      </Link>
      <div id={`${id}-count`}>{children}</div>
    </div>
  );
}

interface IStoreCountsProps {
  subjectId: string;
  storeId: string;
  storeSlug: string;
  language: string;
}

function StoreCountsReader({
  subjectId,
  storeId,
  storeSlug,
  language,
}: IStoreCountsProps) {
  const ru = language === "ru";
  const apiProps = { id: subjectId, ecommerceModuleStoreId: storeId };
  const scope = { storeId, storeSlug, language };
  return (
    <section
      key={storeId}
      aria-label={ru ? "Показатели магазина" : "Store totals"}
      className="grid min-w-0 gap-3 sm:grid-cols-3 sm:gap-4"
    >
      <StoreMetric
        {...scope}
        section="products"
        label={ru ? "Товары" : "Products"}
        Icon={Package}
        color="bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200"
      >
        <Subject
          isServer={false}
          language={language}
          variant="me-ecommerce-module-store-product-count"
          apiProps={apiProps}
        />
      </StoreMetric>
      <StoreMetric
        {...scope}
        section="orders"
        label={ru ? "Заказы" : "Orders"}
        Icon={ShoppingBag}
        color="bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200"
      >
        <Subject
          isServer={false}
          language={language}
          variant="me-ecommerce-module-store-order-count"
          apiProps={apiProps}
        />
      </StoreMetric>
      <StoreMetric
        {...scope}
        section="tasks"
        label={ru ? "Задачи" : "Tasks"}
        Icon={Kanban}
        color="bg-primary/25 text-foreground"
      >
        <Subject
          isServer={false}
          language={language}
          variant="me-ecommerce-module-store-crm-module-task-count"
          apiProps={apiProps}
        />
      </StoreMetric>
    </section>
  );
}

export function StoreManagement({
  widgetId,
  ecommerceModuleStore,
  language,
}: IStoreSectionContentProps) {
  const router = useRouter();
  const storeSlug = ecommerceModuleStore.slug;

  useEffect(() => {
    const { hash, search } = window.location;
    const query = new URLSearchParams(search);
    const taskId = query.get("task");
    const boardHref = storeSectionHref(language, storeSlug, "tasks");
    let destination: string | undefined;

    if (taskId) {
      query.delete("task");
      destination = taskHref(language, storeSlug, taskId);
    } else if (query.get("edit") === "1" && query.has("funnel")) {
      destination = boardHref;
    } else if (hash === "#store-products") {
      destination = storeSectionHref(language, storeSlug, "products");
    } else if (hash === "#store-employees") {
      destination = storeSectionHref(language, storeSlug, "employees");
    } else if (
      hash === "#store-workspace" ||
      [
        "version",
        "funnel",
        "testTask",
        "assignee",
        "status",
        "search",
        "view",
      ].some((key) => query.has(key))
    ) {
      destination = boardHref;
    }

    if (destination) {
      const params = query.toString();
      router.replace(params ? `${destination}?${params}` : destination);
    }
  }, [language, router, storeSlug]);

  return (
    <StoreSection
      widgetId={widgetId}
      ecommerceModuleStore={ecommerceModuleStore}
      language={language}
      section="overview"
      skeleton={
        <div
          role="status"
          aria-busy="true"
          aria-label={
            language === "ru" ? "Загрузка показателей" : "Loading totals"
          }
          className="grid min-w-0 gap-3 sm:grid-cols-3 sm:gap-4"
        >
          {["products", "orders", "tasks"].map((key) => (
            <div
              key={key}
              aria-hidden="true"
              className={`${storeList.row} grid gap-5 p-5 sm:gap-6 sm:p-6`}
            >
              <div className="flex items-center gap-2.5">
                <Skeleton className="size-9 rounded-xl motion-reduce:animate-none" />
                <Skeleton className="h-4 w-1/2 motion-reduce:animate-none" />
              </div>
              <Skeleton className="h-10 w-16 motion-reduce:animate-none" />
            </div>
          ))}
        </div>
      }
      canOpen={(store) => storeMembership(store).manager}
    >
      {({ access }) =>
        access && (
          <StoreCountsReader
            subjectId={access.subjectId}
            storeId={ecommerceModuleStore.id}
            storeSlug={storeSlug}
            language={language}
          />
        )
      }
    </StoreSection>
  );
}
