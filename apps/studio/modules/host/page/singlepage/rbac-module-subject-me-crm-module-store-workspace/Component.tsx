import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { WalletPage } from "../shared/WalletPage";
import { companies } from "../../../../ecommerce/store/shared/fixture";
import { demoWorkflows } from "../../../../crm/shared/demo-workflows";
import { WorkspacePage } from "../shared/WorkspacePage";
import { variant, type IComponentProps } from "./interface";

const routes = {
  list: "/crm/workspace",
  create: "/crm/workspace/new",
  overview: "/ecommerce/stores/[ecommerce.stores.slug]",
  products: "/ecommerce/stores/[ecommerce.stores.slug]/products",
  productCreate: "/ecommerce/stores/[ecommerce.stores.slug]/products/new",
  productDetail:
    "/ecommerce/stores/[ecommerce.stores.slug]/products/[ecommerce.products.id]",
  productEdit:
    "/ecommerce/stores/[ecommerce.stores.slug]/products/[ecommerce.products.id]/edit",
  categoryDetail:
    "/ecommerce/stores/[ecommerce.stores.slug]/products/categories",
  categoryEdit: "/ecommerce/stores/[ecommerce.stores.slug]/products/categories",
  categories: "/ecommerce/stores/[ecommerce.stores.slug]/products/categories",
  attributeKeyDetail:
    "/ecommerce/stores/[ecommerce.stores.slug]/products/attribute-keys",
  attributeKeyEdit:
    "/ecommerce/stores/[ecommerce.stores.slug]/products/attribute-keys",
  attributeKeys:
    "/ecommerce/stores/[ecommerce.stores.slug]/products/attribute-keys",
  attributeDetail:
    "/ecommerce/stores/[ecommerce.stores.slug]/products/attributes",
  attributeEdit:
    "/ecommerce/stores/[ecommerce.stores.slug]/products/attributes",
  attributes: "/ecommerce/stores/[ecommerce.stores.slug]/products/attributes",
  orders: "/ecommerce/stores/[ecommerce.stores.slug]/orders",
  orderDetail:
    "/ecommerce/stores/[ecommerce.stores.slug]/orders/[ecommerce.orders.id]",
  customers: "/ecommerce/stores/[ecommerce.stores.slug]/customers",
  customerDetail:
    "/ecommerce/stores/[ecommerce.stores.slug]/customers/[rbac.subjects.id]",
  employeeEdit:
    "/ecommerce/stores/[ecommerce.stores.slug]/employees/[rbac.subjects.id]",
  employees: "/ecommerce/stores/[ecommerce.stores.slug]/employees",
  employeeCreate: "/ecommerce/stores/[ecommerce.stores.slug]/employees/new",
  employeeDetail:
    "/ecommerce/stores/[ecommerce.stores.slug]/employees/[rbac.subjects.id]",
  taskEdit:
    "/ecommerce/stores/[ecommerce.stores.slug]/crm/tasks/[crm.tasks.id]",
  tasks: "/ecommerce/stores/[ecommerce.stores.slug]/crm",
  taskCreate: "/ecommerce/stores/[ecommerce.stores.slug]/crm/tasks/new",
  taskDetail:
    "/ecommerce/stores/[ecommerce.stores.slug]/crm/tasks/[crm.tasks.id]",
  funnels: "/ecommerce/stores/[ecommerce.stores.slug]/crm/funnels",
  funnelCreate: "/ecommerce/stores/[ecommerce.stores.slug]/crm/funnels/new",
  funnelEdit:
    "/ecommerce/stores/[ecommerce.stores.slug]/crm/funnels/[crm.funnels.slug]",
  settings: "/ecommerce/stores/[ecommerce.stores.slug]/settings",
} satisfies Record<NonNullable<IComponentProps["screen"]>, string>;

export function Component({
  language = "ru",
  screen = "list",
  walletView,
  storeId,
  empty,
  state,
  longValues,
}: IComponentProps = {}) {
  if (walletView)
    return (
      <WalletPage
        key={walletView}
        language={language}
        state={state}
        company
        storeId={storeId}
        view={walletView}
        empty={empty}
        longValues={longValues}
      />
    );
  const businesses = companies.map((company, index) => ({
    ...company,
    title:
      longValues && index === 0
        ? "North · Архитектурное бюро и мастерская реставрации предметов интерьера и световых инсталляций"
        : language === "en"
          ? ["North Workshop", "Prisma Studio"][index] || company.title
          : company.title,
  }));
  return (
    <WorkspacePage
      variant={variant}
      language={language}
      path={routes[screen]}
      title={language === "en" ? "Companies" : "Компании"}
      state={state}
      list={screen === "list" ? "companies" : undefined}
    >
      <RbacModuleWidget
        key={JSON.stringify([language, empty, longValues, screen, storeId])}
        variant="subject-me-crm-module-store-workspace"
        language={language}
        screen={screen}
        storeId={storeId}
        companies={empty ? [] : businesses}
        workflows={demoWorkflows}
      />
    </WorkspacePage>
  );
}
