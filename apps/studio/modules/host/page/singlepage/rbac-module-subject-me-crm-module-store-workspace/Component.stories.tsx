import { workspaceParameters } from "../shared/workspaceStory";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { Component as Page } from "../..";

const meta = {
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-crm-module-store-workspace",
  title:
    "Modules/Host/Page/Singlepage/rbac-module-subject-me-crm-module-store-workspace",
  component: Page,
  tags: ["autodocs"],
  argTypes: {
    storeId: { control: false },
    role: {
      control: "select",
      options: ["owner", "manager", "finance", "employee", "revoked"],
    },
  },
  parameters: workspaceParameters(
    "rbac-module-subject-me-crm-module-store-workspace",
  ),
  args: { variant: "rbac-module-subject-me-crm-module-store-workspace" },
} satisfies Meta<
  Extract<
    ComponentProps<typeof Page>,
    { variant: "rbac-module-subject-me-crm-module-store-workspace" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const English: Story = { args: { language: "en" } };
export const Empty: Story = { args: { empty: true } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "error" } };
export const LongValues: Story = { args: { longValues: true } };

export const Create: Story = {
  name: "Создать компанию",
  args: { screen: "create" },
};
export const Overview: Story = {
  name: "Обзор магазина",
  args: { screen: "overview" },
};
export const Products: Story = { name: "Товары", args: { screen: "products" } };
export const ProductCreate: Story = {
  name: "Создание товара",
  args: { screen: "productCreate" },
};
export const ProductDetail: Story = {
  name: "Карточка товара",
  args: { screen: "productDetail" },
};
export const ProductEdit: Story = {
  name: "Редактирование товара",
  args: { screen: "productEdit" },
};
export const Categories: Story = {
  name: "Категории товаров",
  args: { screen: "categories" },
};
export const AttributeKeys: Story = {
  name: "Ключи атрибутов",
  args: { screen: "attributeKeys" },
};
export const Attributes: Story = {
  name: "Атрибуты товаров",
  args: { screen: "attributes" },
};
export const Orders: Story = {
  name: "Заказы магазина",
  args: { screen: "orders" },
};
export const OrderDetail: Story = {
  name: "Заказ магазина",
  args: { screen: "orderDetail" },
};
export const Customers: Story = {
  name: "Клиенты",
  args: { screen: "customers" },
};
export const CustomerDetail: Story = {
  name: "Карточка клиента",
  args: { screen: "customerDetail" },
};
export const Employees: Story = {
  name: "Сотрудники",
  args: { screen: "employees" },
};
export const EmployeeCreate: Story = {
  name: "Добавление сотрудника",
  args: { screen: "employeeCreate" },
};
export const EmployeeDetail: Story = {
  name: "Карточка сотрудника",
  args: { screen: "employeeDetail" },
};
export const Tasks: Story = {
  name: "Задачи магазина",
  args: { screen: "tasks" },
};
export const TaskCreate: Story = {
  name: "Создание задачи",
  args: { screen: "taskCreate" },
};
export const TaskDetail: Story = {
  name: "Карточка задачи",
  args: { screen: "taskDetail" },
};
export const Funnels: Story = { name: "Воронки", args: { screen: "funnels" } };
export const FunnelCreate: Story = {
  name: "Создание воронки",
  args: { screen: "funnelCreate" },
};
export const FunnelEdit: Story = {
  name: "Редактирование воронки",
  args: { screen: "funnelEdit" },
};
export const Settings: Story = {
  name: "Настройки компании",
  args: { screen: "settings" },
};

export const Manager: Story = {
  name: "Менеджер",
  args: { screen: "overview", role: "manager" },
};
export const FinanceManager: Story = {
  name: "Менеджер с доступом к платежам",
  args: { screen: "orderDetail", role: "finance" },
};
export const Employee: Story = {
  name: "Сотрудник без доступа к обзору",
  args: { screen: "overview", role: "employee" },
};
export const Revoked: Story = {
  name: "Доступ отозван",
  args: { screen: "overview", role: "revoked" },
};
export const RestrictedTotal: Story = {
  name: "Нет доступа к показателю",
  args: { screen: "overview", restrictedTotal: true },
};
