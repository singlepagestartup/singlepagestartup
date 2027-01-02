import { storeMeta, type StoreStory } from "./storyMeta";

export default {
  ...storeMeta,
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-crm-module-store-workspace",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Store/Customers",
};

export const Customers: StoreStory = {
  name: "Find",
  args: { screen: "customers" },
};
export const CustomerDetail: StoreStory = {
  name: "Overview",
  args: { screen: "customerDetail" },
};
