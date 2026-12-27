import type { SubjectServiceDependencies } from "../../../index";
export type AccountServices = SubjectServiceDependencies<
  | "isAuthorizedService"
  | "repository"
  | "findById"
  | "ecommerceModuleOrderCancelSubscriptionRenewal"
>;

export type AccessServices = Pick<
  AccountServices,
  "module" | "modules" | "findById"
>;

export { PersonalWallet } from "./personal-wallet";
export { StoreOwner } from "./store-owner";
export { StoreWallet } from "./store-wallet";
export { WalletSource } from "./wallet-source";
export { AvailableWallets } from "./available-wallets";
export { Buyer } from "./buyer";
export { Seller } from "./seller";
