import { moneyMeta, type MoneyStory } from "./storyMeta";

export default {
  ...moneyMeta,
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-money",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Money/Wallet/Transfer",
};

export const Transfer: MoneyStory = {
  name: "Create",
  args: { view: "transfer" },
};
export const TransferWithoutBank: MoneyStory = {
  name: "No bank",
  args: { funded: false, view: "transfer" },
};
