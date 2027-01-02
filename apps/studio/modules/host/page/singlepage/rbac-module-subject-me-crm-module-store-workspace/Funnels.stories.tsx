import { storeMeta, type StoreStory } from "./storyMeta";

export default {
  ...storeMeta,
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-crm-module-store-workspace",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Store/Funnels",
};

export const Funnels: StoreStory = {
  name: "Find",
  args: { screen: "funnels" },
};
export const FunnelCreate: StoreStory = {
  name: "Create",
  args: { screen: "funnelCreate" },
};
export const FunnelEdit: StoreStory = {
  name: "Edit",
  args: { screen: "funnelEdit" },
};
