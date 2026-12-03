# Subjects to Billing transactions

For each work transaction RBAC records the acting Subject and the accepted funding terms. The wallet owners identify the sender, recipient and any advance recipient. The CRM task’s primary funnel identifies the Store. The Store and operation key identify the request on retry. On reservation, the relation captures the authorized funding arrangement and provider account used for this work. Reconciliation updates the provider result under the reservation lock. Store operations compose this relation with the CRM task association and the Billing receipt.

The Subject transactions table in RBAC admin includes account transactions without a CRM task. It shows each participating Subject when the corresponding wallet has a Subject owner and the Store when the transaction has a task with a primary funnel. The read-only admin endpoint requires an explicit role grant or root access.

When a store pays for measured usage without a spending limit, the reservation records `workFunding.actualCost`. The store reserves the estimated cost before the provider call. Settlement pays the agent the recorded USD cost. If it exceeds the estimate, settlement uses the store’s available balance after other reservations. When the balance is insufficient, the completed result and the original reservation stay available for retry after funding.

RBAC links the execution to its Billing reservation. The provider settings API uses that link to show the execution ID, step, event and publication in the store owner’s history.
