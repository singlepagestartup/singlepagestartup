# Funnel

The store funnel configuration applies to new and open tasks as soon as it is saved.

CRM stores the definition, revision and ordered stage links. Ecommerce owns the [association between a store and its funnel](../../../ecommerce/relations/stores-to-crm-module-funnels/README.md).

## Funnel types

- `individual-service` runs the stages of a purchased service. The store owner assigns it to a product.
- `consultation` handles a conversation with a store consultant, who can offer the customer several services.
- `physical-order` follows a physical order through its fulfillment stages.

## Linear stages in the store editor

The store owner selects the funnel on the service product in Ecommerce. The owner chooses one store AI employee for the service funnel. Each stage has its own instructions, work model and optional Decision model. The same employee runs every active stage. The owner can change the employee after closing the open tasks. RBAC Subject uses the conversation and the current stage to request a decision through Execution.

For a fixed-price service, the seller marks the stage that sends a preview and issues the invoice. The invoice must be paid before the next stage can deliver the file and process revisions. The customer's confirmation completes the review stage.

See the [CRM workflow contract](../../README.md#store-workflows).
