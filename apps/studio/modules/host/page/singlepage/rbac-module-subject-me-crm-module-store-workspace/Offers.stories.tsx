import { storeMeta, type StoreStory } from "./storyMeta";

export default {
  ...storeMeta,
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-crm-module-store-workspace",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Store/Offers",
};

export const Products: StoreStory = {
  name: "Find",
  args: { screen: "products" },
};
export const ProductCreate: StoreStory = {
  name: "Create",
  args: { screen: "productCreate" },
};
export const ProductDetail: StoreStory = {
  name: "Overview",
  args: { screen: "productDetail" },
};
export const ProductEdit: StoreStory = {
  name: "Edit",
  args: { screen: "productEdit" },
};
