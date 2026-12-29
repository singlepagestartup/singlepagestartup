import type { IWalletResults } from "@sps/rbac/models/subject/sdk/model";
import type { IModel } from "@sps/rbac/models/widget/sdk/model";
import type {
  IComponentProps as IParent,
  IComponentPropsExtended as IParentExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";

export const variant = "subject-me-ecommerce-module-store-wallets" as const;

export interface IComponentProps extends IParent<IModel, typeof variant> {
  ecommerceModuleStoreId: string;
  billingModuleWalletId?: string;
  billingModuleTransactionId?: string;
}

export interface IComponentPropsExtended extends IParentExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}

export const storeAccountRoleLabels: Record<
  "ru" | "en",
  Record<IWalletResults["storeAccounts"][number]["role"], string>
> = {
  ru: {
    revenue: "Приём платежей",
    "work-funding": "Оплата работ",
    "bank-settlement": "Расчётный счёт банка",
    exchange: "Обмен валюты",
    commission: "Банковская комиссия",
    servicing: "Обслуживание счёта",
  },
  en: {
    revenue: "Accept payments",
    "work-funding": "Work funding",
    "bank-settlement": "Bank settlement",
    exchange: "Currency exchange",
    commission: "Bank fees",
    servicing: "Account servicing",
  },
};
