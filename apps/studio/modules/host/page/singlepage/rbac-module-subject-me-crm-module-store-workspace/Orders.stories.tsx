import { storeMeta, type StoreStory } from "./storyMeta";

export default {
  ...storeMeta,
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-crm-module-store-workspace",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Store/Orders",
};

export const Orders: StoreStory = { name: "Find", args: { screen: "orders" } };
export const OrderDetail: StoreStory = {
  name: "Overview",
  args: { screen: "orderDetail" },
};
