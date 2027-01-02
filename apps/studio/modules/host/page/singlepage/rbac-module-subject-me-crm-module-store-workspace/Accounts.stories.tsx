import { storeMeta, type StoreStory } from "./storyMeta";

export default {
  ...storeMeta,
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-crm-module-store-workspace",
  title: "Modules/Host/Page/Singlepage/RBAC/Subject/Me/Store/Accounts",
};

export const Company: StoreStory = {
  name: "Find",
  args: { walletView: "list" },
};
export const CompanyBalance: StoreStory = {
  name: "Balance",
  args: { walletView: "balance" },
};
export const CompanyTransactions: StoreStory = {
  name: "Transactions",
  args: { walletView: "transactions" },
};
export const CompanyTransaction: StoreStory = {
  name: "Transaction",
  args: { walletView: "transaction" },
};
export const CompanyTransfer: StoreStory = {
  name: "Transfer",
  args: { walletView: "transfer" },
};
export const CompanySettings: StoreStory = {
  name: "Settings",
  args: { walletView: "settings" },
};
