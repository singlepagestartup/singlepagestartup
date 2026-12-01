# Subjects to Billing transactions

For each work transaction RBAC records the actor, payer and recipient authorized for the store. The store and operation key identify the request on retry. On reservation, the relation captures the authorized funding arrangement and provider account used for this work. Reconciliation updates the provider result under the reservation lock. The Subject transactions table in RBAC admin shows the transaction, Store and participating subjects. The read-only admin endpoint requires an explicit role grant or root access. Store operations compose this relation with the CRM task association and the Billing receipt.

Agent stores the reservation ID on its WorkAttempt. The provider settings API uses the link to include the attempt, step, event and publication in the store owner’s history.
