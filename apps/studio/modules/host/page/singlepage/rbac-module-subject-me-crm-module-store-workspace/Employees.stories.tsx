import { storeMeta, type StoreStory } from "./storyMeta";

export default {
  ...storeMeta,
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-crm-module-store-workspace",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Store/Employees",
};

export const Employees: StoreStory = {
  name: "Find",
  args: { screen: "employees" },
};
export const EmployeeCreate: StoreStory = {
  name: "Create",
  args: { screen: "employeeCreate" },
};
export const EmployeeDetail: StoreStory = {
  name: "Overview",
  args: { screen: "employeeDetail" },
};
export const EmployeeEdit: StoreStory = {
  name: "Edit",
  args: { screen: "employeeEdit" },
};
