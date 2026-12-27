import {
  CheckoutWalletOptions as ParentCheckoutWalletOptions,
  PrepareWalletPayment as ParentPrepareWalletPayment,
  PrepareStoreWalletPayment as ParentPrepareStoreWalletPayment,
  ConfirmWalletPayment as ParentConfirmWalletPayment,
  ConfirmStoreWalletPayment as ParentConfirmStoreWalletPayment,
  CancelSubscriptionRenewal as ParentCancelSubscriptionRenewal,
  OrderPayments as ParentOrderPayments,
  StoreOrderPayments as ParentStoreOrderPayments,
  AllocateOrderPayout as ParentAllocateOrderPayout,
  RecordOrderWorkExpense as ParentRecordOrderWorkExpense,
} from "../../../../singlepage/billing/accounts/orders";

export class CheckoutWalletOptions extends ParentCheckoutWalletOptions {}
export class PrepareWalletPayment extends ParentPrepareWalletPayment {}
export class PrepareStoreWalletPayment extends ParentPrepareStoreWalletPayment {}
export class ConfirmWalletPayment extends ParentConfirmWalletPayment {}
export class ConfirmStoreWalletPayment extends ParentConfirmStoreWalletPayment {}
export class CancelSubscriptionRenewal extends ParentCancelSubscriptionRenewal {}
export class OrderPayments extends ParentOrderPayments {}
export class StoreOrderPayments extends ParentStoreOrderPayments {}
export class AllocateOrderPayout extends ParentAllocateOrderPayout {}
export class RecordOrderWorkExpense extends ParentRecordOrderWorkExpense {}
