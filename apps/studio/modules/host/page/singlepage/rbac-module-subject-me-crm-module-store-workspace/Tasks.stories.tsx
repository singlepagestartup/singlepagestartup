import { storeMeta, type StoreStory } from "./storyMeta";

export default {
  ...storeMeta,
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-crm-module-store-workspace",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Store/Tasks",
};

export const Tasks: StoreStory = { name: "Find", args: { screen: "tasks" } };
export const TaskCreate: StoreStory = {
  name: "Create",
  args: { screen: "taskCreate" },
};
export const TaskDetail: StoreStory = {
  name: "Overview",
  args: { screen: "taskDetail" },
};
export const TaskEdit: StoreStory = {
  name: "Edit",
  args: { screen: "taskEdit" },
};
