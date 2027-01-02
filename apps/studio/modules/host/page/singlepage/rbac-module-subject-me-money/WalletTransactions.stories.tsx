import { moneyMeta, type MoneyStory } from "./storyMeta";

export default {
  ...moneyMeta,
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-money",
  title:
    "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Money/Wallet/Transactions",
};

export const Transactions: MoneyStory = {
  name: "Find",
  args: { view: "transactions" },
};
export const Transaction: MoneyStory = {
  name: "Overview",
  args: { view: "transaction" },
};
export const EmptyTransactions: MoneyStory = {
  name: "Empty",
  args: { funded: false, view: "transactions" },
};
export const UnavailableTransaction: MoneyStory = {
  name: "Missing",
  args: { funded: false, view: "transaction" },
};
