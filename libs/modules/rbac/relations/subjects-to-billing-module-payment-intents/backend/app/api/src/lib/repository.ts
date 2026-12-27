import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import {
  DatabaseRepository,
  registerRecordEndpoint,
} from "@sps/shared-backend-api";
import { Table as PaymentIntent } from "@sps/billing/models/payment-intent/backend/repository/database";
import { Table } from "@sps/rbac/relations/subjects-to-billing-module-payment-intents/backend/repository/database";

registerRecordEndpoint(
  Table,
  Table.billingModulePaymentIntentId,
  PaymentIntent,
);

@injectable()
@injectFromBase()
export class Repository extends DatabaseRepository<typeof Table> {}
