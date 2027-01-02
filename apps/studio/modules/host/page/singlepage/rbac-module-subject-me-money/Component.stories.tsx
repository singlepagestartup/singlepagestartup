import { moneyMeta, type MoneyStory } from "./storyMeta";

export default {
  ...moneyMeta,
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-money",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Money/All Wallets",
};

export const Default: MoneyStory = { name: "Find" };
export const NewWallet: MoneyStory = {
  name: "Single",
  args: { funded: false, view: "list" },
};
export const Empty: MoneyStory = { name: "Empty", args: { empty: true } };
export const Loading: MoneyStory = {
  name: "Loading",
  args: { state: "loading" },
};
export const Error: MoneyStory = { name: "Error", args: { state: "error" } };
