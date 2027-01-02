import { storeMeta, type StoreStory } from "./storyMeta";

export default {
  ...storeMeta,
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-crm-module-store-workspace",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Store/Companies",
};

export const Default: StoreStory = { name: "Find" };
export const Create: StoreStory = { args: { screen: "create" } };
export const Overview: StoreStory = { args: { screen: "overview" } };
export const Settings: StoreStory = { args: { screen: "settings" } };
export const Empty: StoreStory = { args: { empty: true } };
export const Loading: StoreStory = { args: { state: "loading" } };
export const Error: StoreStory = { args: { state: "error" } };
