import { storeMeta, type StoreStory } from "./storyMeta";

export default {
  ...storeMeta,
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-crm-module-store-workspace",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Store/Attributes",
};

export const Attributes: StoreStory = {
  name: "Find",
  args: { screen: "attributes" },
};
export const AttributeDetail: StoreStory = {
  name: "Overview",
  args: { screen: "attributeDetail" },
};
export const AttributeEdit: StoreStory = {
  name: "Edit",
  args: { screen: "attributeEdit" },
};
