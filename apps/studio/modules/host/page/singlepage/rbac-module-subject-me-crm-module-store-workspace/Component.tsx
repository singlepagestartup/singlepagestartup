import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { companies } from "../../../../rbac/widget/singlepage/subject-me-crm-module-store-workspace/fixture";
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
  categories: "/ecommerce/stores/[ecommerce.stores.slug]/products/categories",
  attributeKeys:
    "/ecommerce/stores/[ecommerce.stores.slug]/products/attribute-keys",
  attributes: "/ecommerce/stores/[ecommerce.stores.slug]/products/attributes",
  orders: "/ecommerce/stores/[ecommerce.stores.slug]/orders",
  orderDetail:
    "/ecommerce/stores/[ecommerce.stores.slug]/orders/[ecommerce.orders.id]",
  customers: "/ecommerce/stores/[ecommerce.stores.slug]/customers",
  customerDetail:
    "/ecommerce/stores/[ecommerce.stores.slug]/customers/[rbac.subjects.id]",
  employees: "/ecommerce/stores/[ecommerce.stores.slug]/employees",
  employeeCreate: "/ecommerce/stores/[ecommerce.stores.slug]/employees/new",
  employeeDetail:
    "/ecommerce/stores/[ecommerce.stores.slug]/employees/[rbac.subjects.id]",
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
  storeId,
  role,
  restrictedTotal,
  empty,
  state,
  longValues,
}: IComponentProps = {}) {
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
    >
      <RbacModuleWidget
        key={JSON.stringify([
          language,
          empty,
          longValues,
          screen,
          storeId,
          role,
          restrictedTotal,
        ])}
        variant="subject-me-crm-module-store-workspace"
        language={language}
        screen={screen}
        storeId={storeId}
        role={role}
        restrictedTotal={restrictedTotal}
        companies={empty ? [] : businesses}
        workflows={demoWorkflows}
      />
    </WorkspacePage>
  );
}
