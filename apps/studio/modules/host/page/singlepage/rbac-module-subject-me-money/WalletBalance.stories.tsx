import { moneyMeta, type MoneyStory } from "./storyMeta";

export default {
  ...moneyMeta,
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-money",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Money/Wallet/Balance",
};

export const Balance: MoneyStory = {
  name: "Overview",
  args: { view: "balance" },
};
export const NoBank: MoneyStory = {
  name: "No bank",
  args: { funded: true, view: "no-bank" },
};
