import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { Service as ParentService } from "../singlepage";

@injectable()
@injectFromBase()
export class Service extends ParentService {}

export type {
  IInvoiceSettlement,
  IProviderApplication,
  IProviderCharge,
  IProviderIdentification,
  IProviderPayment,
  IWalletCheckout,
} from "../singlepage";
