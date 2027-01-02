import type { SubjectServiceDependencies } from "../../../index";
export type AccountServices = SubjectServiceDependencies<
  | "repository"
  | "findById"
  | "ecommerceModuleOrderCancelSubscriptionRenewal"
  | "workPayment"
>;

export type AccessServices = Pick<
  AccountServices,
  "module" | "modules" | "findById"
>;

export { PersonalWallet } from "./personal-wallet";
export { StoreOwner } from "./store-owner";
export { StoreWallet } from "./store-wallet";
export { WalletRecipient } from "./wallet-recipient";
export { WalletSource } from "./wallet-source";
export { AvailableWallets } from "./available-wallets";
export { Buyer } from "./buyer";
export { Seller } from "./seller";
