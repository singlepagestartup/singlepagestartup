# Funnel

The store funnel configuration applies to new and open tasks as soon as it is saved.

CRM stores the definition, revision and ordered stage links. Ecommerce owns the [association between a store and its funnel](../../../ecommerce/relations/stores-to-crm-module-funnels/README.md).

## Records and configuration

The Funnel CRUD API stores the definition metadata, bindings and revision.
The ordered stages belong to `funnels-to-stages`. An administrator can create
a draft with its initial stage key, then link that stage through the relation.
The CRM service's `findByIdConfiguration` assembles an `IFunnelConfiguration`
from the saved metadata and linked stages. The store's funnel editor uses the
scoped save and edit commands to validate the complete configuration and
reconcile open tasks.

## Funnel types

- `individual-service` runs the stages of a purchased service. The store owner assigns it to a product.
- `consultation` handles a conversation with a store consultant, who can offer the customer several services.
- `physical-order` follows a physical order through its fulfillment stages.

## Linear stages in the store editor

The store owner selects the funnel on the service product in Ecommerce. The owner chooses one store AI employee for the service funnel. Each stage has its own instructions, work model and optional Decision model. The same employee runs every active stage. The owner can change the employee after closing the open tasks. RBAC Subject uses the conversation and the current stage to request a decision through Execution.

For an ongoing chat, choose **Ongoing chat** on the only active chat stage of an individual service and select **Per action** on the store offer. The buyer pays for model usage under the order tariff and can return to the same conversation after a pause. The employee answers each message without a stage completion check or a silence deadline. An assigned manager can close the task manually.

For a fixed-price service, the seller marks the stage that sends a preview and issues the invoice. The invoice must be paid before the next stage can deliver the file and process revisions. The customer's confirmation completes the review stage.

See the [CRM workflow contract](../../README.md#store-workflows).
