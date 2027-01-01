import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { Component as Page } from "../..";

const meta = {
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-crm-module-store-workspace",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/CRM/Store/Management",
  component: Page,
  argTypes: {
    storeId: { control: false },
    role: {
      control: "select",
      options: ["owner", "manager", "finance", "employee", "revoked"],
    },
  },
  parameters: { layout: "fullscreen" },
  args: {
    language: "en",
    variant: "rbac-module-subject-me-crm-module-store-workspace",
  },
} satisfies Meta<
  Extract<
    ComponentProps<typeof Page>,
    { variant: "rbac-module-subject-me-crm-module-store-workspace" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const Empty: Story = { args: { empty: true } };
export const Loading: Story = { args: { state: "loading" } };
export const Error: Story = { args: { state: "error" } };

export const Create: Story = {
  name: "Create company",
  args: { screen: "create" },
};
export const Overview: Story = {
  args: { screen: "overview" },
};
export const Products: Story = { args: { screen: "products" } };
export const ProductCreate: Story = {
  args: { screen: "productCreate" },
};
export const ProductDetail: Story = {
  name: "Product Overview",
  args: { screen: "productDetail" },
};
export const ProductEdit: Story = {
  args: { screen: "productEdit" },
};
export const Categories: Story = {
  args: { screen: "categories" },
};
export const AttributeKeys: Story = {
  args: { screen: "attributeKeys" },
};
export const Attributes: Story = {
  args: { screen: "attributes" },
};
export const Orders: Story = {
  args: { screen: "orders" },
};
export const OrderDetail: Story = {
  name: "Order Overview",
  args: { screen: "orderDetail" },
};
export const Customers: Story = {
  args: { screen: "customers" },
};
export const CustomerDetail: Story = {
  name: "Customer Overview",
  args: { screen: "customerDetail" },
};
export const Employees: Story = {
  args: { screen: "employees" },
};
export const EmployeeCreate: Story = {
  args: { screen: "employeeCreate" },
};
export const EmployeeDetail: Story = {
  name: "Employee Overview",
  args: { screen: "employeeDetail" },
};
export const Tasks: Story = {
  args: { screen: "tasks" },
};
export const TaskCreate: Story = {
  args: { screen: "taskCreate" },
};
export const TaskDetail: Story = {
  name: "Task Overview",
  args: { screen: "taskDetail" },
};
export const Funnels: Story = { args: { screen: "funnels" } };
export const FunnelCreate: Story = {
  args: { screen: "funnelCreate" },
};
export const FunnelEdit: Story = {
  args: { screen: "funnelEdit" },
};
export const Settings: Story = {
  args: { screen: "settings" },
};

export const Manager: Story = {
  args: { screen: "overview", role: "manager" },
};
export const FinanceManager: Story = {
  name: "Manager with payment access",
  args: { screen: "orderDetail", role: "finance" },
};
export const Employee: Story = {
  name: "Employee without dashboard access",
  args: { screen: "overview", role: "employee" },
};
export const Revoked: Story = {
  name: "Access revoked",
  args: { screen: "overview", role: "revoked" },
};
export const RestrictedTotal: Story = {
  name: "Restricted metric",
  args: { screen: "overview", restrictedTotal: true },
};
