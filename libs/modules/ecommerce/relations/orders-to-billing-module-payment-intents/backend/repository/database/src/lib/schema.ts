import * as pgCore from "drizzle-orm/pg-core";
import { fields } from "./fields";

export type {
  IAcceptedPurchaseCharge,
  IPurchaseSnapshot,
  IAcceptedPurchaseTerms,
  IWalletPurchaseTerms,
} from "./fields/singlepage";

export const walletCheckoutVariant = "wallet-checkout";

export const moduleName = "sps_ee";
export const table = "os_to_bg_me_pt_is_cvb";

const pgTable = pgCore.pgTableCreator((name) => `${moduleName}_${name}`);

export const Table = pgTable(table, {
  ...fields,
});
