import { moneyMeta, type MoneyStory } from "./storyMeta";

export default {
  ...moneyMeta,
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-money",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Money/Wallet/Settings",
};

export const Settings: MoneyStory = {
  name: "Edit",
  args: { view: "settings" },
};
