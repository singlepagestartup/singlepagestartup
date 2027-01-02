import { StoreHeaderSkeleton, StoreNavigationSkeleton } from "./Skeleton";
import { storeMembership } from "./store-membership";
import type { IModel as IEcommerceModuleStore } from "@sps/ecommerce/models/store/sdk/model";
import {
  walletHref,
  type IStoreMembership,
  type TStoreCatalogDirectoryKind,
} from "@sps/rbac/models/subject/sdk/model";
import { Component as WidgetsToEcommerceModuleWidgets } from "@sps/rbac/relations/widgets-to-ecommerce-module-widgets/frontend/component";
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
import Link from "next/link";
import { StoreCatalogNav } from "./products/StoreCatalogNav";
import { storeSectionHref, type TStoreSection } from "./paths";

interface IStoreHeaderProps {
  widgetId: string;
  language: string;
  storeId: string;
  storeSlug: string;
  ecommerceModuleStore?: IEcommerceModuleStore;
  section: TStoreSection;
  directory?: TStoreCatalogDirectoryKind;
  pending?: boolean;
  access?: Pick<IStoreMembership, "variants">;
}

export function StoreHeader({
  widgetId,
  language,
  storeId,
  storeSlug,
  ecommerceModuleStore,
  section,
  directory,
  access,
  pending,
}: IStoreHeaderProps) {
  const ru = language === "ru";
  const { owner, manager } = storeMembership(access);
  const skeleton = <StoreHeaderSkeleton catalog={section === "products"} />;
  const links = [
    {
      section: "overview",
      label: ru ? "Обзор" : "Overview",
      Icon: LayoutDashboard,
      show: manager,
    },
    {
      section: "products",
      label: ru ? "Товары" : "Products",
      Icon: Package,
      show: true,
    },
    {
      section: "orders",
      label: ru ? "Заказы" : "Orders",
      Icon: ShoppingBag,
      show: manager,
    },
    {
      section: "customers",
      label: ru ? "Клиенты" : "Customers",
      Icon: ContactRound,
      show: manager,
    },
    {
      section: "employees",
      label: ru ? "Сотрудники" : "Employees",
      Icon: Users,
      show: manager,
    },
    {
      section: "tasks",
      label: ru ? "Задачи" : "Tasks",
      Icon: Kanban,
      show: Boolean(access),
    },
    {
      section: "funnels",
      label: ru ? "Воронки" : "Funnels",
      Icon: Workflow,
      show: manager,
    },
    {
      section: "wallets",
      label: ru ? "Счета" : "Accounts",
      Icon: Wallet,
      show: true,
    },
    {
      section: "settings",
      label: ru ? "Настройки" : "Settings",
      Icon: Settings,
      show: owner,
    },
  ] as const;

  return (
    <WidgetsToEcommerceModuleWidgets
      language={language}
      isServer={false}
      variant="find"
      skeleton={skeleton}
      apiProps={{
        params: {
          filters: {
            and: [{ column: "widgetId", method: "eq", value: widgetId }],
          },
        },
      }}
    >
      {({ data }) =>
        data?.map((relation) => (
          <WidgetsToEcommerceModuleWidgets
            key={relation.id}
            isServer={false}
            variant="default"
            skeleton={skeleton}
            dataSource="props"
            data={relation}
            language={language}
            ecommerceModuleStoreId={storeId}
            ecommerceModuleStore={ecommerceModuleStore}
          >
            {pending ? (
              <StoreNavigationSkeleton catalog={section === "products"} />
            ) : (
              <nav
                aria-label={ru ? "Разделы магазина" : "Store sections"}
                className="flex min-w-0 flex-wrap gap-x-3 border-t border-border px-4 sm:gap-x-5 sm:px-6"
              >
                {links
                  .filter(({ show }) => show)
                  .map(({ section: target, label, Icon }) => (
                    <Link
                      key={target}
                      href={
                        target === "wallets"
                          ? walletHref({ language, storeId })
                          : storeSectionHref(language, storeSlug, target)
                      }
                      aria-current={section === target ? "page" : undefined}
                      className="inline-flex min-h-11 items-center gap-2 border-b-2 border-transparent px-1 py-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-ring aria-[current=page]:border-primary aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
                    >
                      <Icon aria-hidden="true" className="size-4 shrink-0" />
                      {label}
                    </Link>
                  ))}
              </nav>
            )}
            {section === "products" && access && (
              <StoreCatalogNav
                language={language}
                storeSlug={storeSlug}
                directory={directory}
              />
            )}
          </WidgetsToEcommerceModuleWidgets>
        ))
      }
    </WidgetsToEcommerceModuleWidgets>
  );
}
