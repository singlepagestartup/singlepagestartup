import { storeMeta, type StoreStory } from "./storyMeta";

export default {
  ...storeMeta,
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-crm-module-store-workspace",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Store/Attribute Keys",
};

export const AttributeKeys: StoreStory = {
  name: "Find",
  args: { screen: "attributeKeys" },
};
export const AttributeKeyDetail: StoreStory = {
  name: "Overview",
  args: { screen: "attributeKeyDetail" },
};
export const AttributeKeyEdit: StoreStory = {
  name: "Edit",
  args: { screen: "attributeKeyEdit" },
};
