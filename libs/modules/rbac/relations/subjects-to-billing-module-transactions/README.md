# Subjects to Billing transactions

The `work` variant records the acting Subject and the accepted funding terms. The wallet links identify the sender, recipient, funding provider and advance recipient through their owners. The `settlement-provider` and `reconciler` variants identify the settlement provider and the operator who confirmed a provider statement.

The linked execution identifies the provider connection used for the call and its original executor, including after a credential rotation. Reconciliation checks both under the reservation lock. The CRM task’s primary funnel identifies the Store. The Store and operation key identify the receipt on retry. For a metered order, the `request-hold` link between Billing transactions identifies the buyer’s hold for the request. Each provider execution has its own reservation.

The Subject transactions table in RBAC admin includes account transactions without a CRM task. It shows each participating Subject when the corresponding wallet has a Subject owner and the Store when the transaction has a task with a primary funnel. `api.findParticipants({ params })` reads the participants through `GET /api/rbac/subjects-to-billing-module-transactions/participants`, with the usual filters, ordering and pagination. The route requires its own read permission and returns only associations the caller can read. Standard CRUD operations return the stored association's public fields. The operation key, provider work and funding source are private to the work ledger.

When a store pays for measured usage without a spending limit, the reservation records `workFunding.actualCost`. The store reserves the estimated cost before the provider call. Settlement pays the agent the recorded USD cost. If it exceeds the estimate, settlement uses the store’s available balance after other reservations. When the balance is insufficient, the completed result and the original reservation stay available for retry after funding.

RBAC links the execution to its Billing reservation. The provider settings API uses that link to show the execution ID, step, event and publication in the store owner’s history.
