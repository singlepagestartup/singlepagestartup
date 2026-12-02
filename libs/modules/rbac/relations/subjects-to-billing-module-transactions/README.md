# Subjects to Billing transactions

For each work transaction RBAC records the actor, payer and recipient authorized for the store. The store and operation key identify the request on retry. On reservation, the relation captures the authorized funding arrangement and provider account used for this work. Reconciliation updates the provider result under the reservation lock. The Subject transactions table in RBAC admin shows the transaction, Store and participating subjects. The read-only admin endpoint requires an explicit role grant or root access. Store operations compose this relation with the CRM task association and the Billing receipt.

When a store pays for measured usage without a spending limit, the reservation records `workFunding.actualCost`. The store reserves the estimated cost before the provider call. Settlement pays the agent the recorded USD cost. If it exceeds the estimate, settlement uses the store’s available balance after other reservations. When the balance is insufficient, the completed result and the original reservation stay available for retry after funding.

Agent stores the reservation ID on its WorkAttempt. The provider settings API uses the link to include the attempt, step, event and publication in the store owner’s history.
