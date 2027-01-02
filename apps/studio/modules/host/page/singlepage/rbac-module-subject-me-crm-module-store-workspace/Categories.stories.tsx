import { storeMeta, type StoreStory } from "./storyMeta";

export default {
  ...storeMeta,
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-crm-module-store-workspace",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Store/Categories",
};

export const Categories: StoreStory = {
  name: "Find",
  args: { screen: "categories" },
};
export const CategoryDetail: StoreStory = {
  name: "Overview",
  args: { screen: "categoryDetail" },
};
export const CategoryEdit: StoreStory = {
  name: "Edit",
  args: { screen: "categoryEdit" },
};
