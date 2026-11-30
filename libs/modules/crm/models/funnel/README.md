# Funnel

The store funnel configuration applies to new and open tasks as soon as it is saved.

The server derives each slug from the funnel name when it creates the funnel or
backfills an existing funnel. The slug stays stable after a rename and is
unique within the store. The store CRM reserves `new` for creating a funnel.

## Linear stages in the store editor

The editor saves stages in their displayed order. On a stage assigned to an AI employee, each customer or employee message triggers a separate check of the completion condition against the conversation. A positive decision advances to the next active stage. A negative decision leaves the task on its current stage. Staff can also complete an ordinary stage manually. The checkout stage uses the payment recorded on the order. A review stage uses the customer’s acceptance of the current result.

When the response deadline expires, the task closes without a result. Its linked order is marked canceled while it is still awaiting fulfillment.

For commissioned files, the customer can request changes, accept the preview and pay the quoted price in the order chat. The assigned agent can then send the purchased file according to the stage instructions.

For a metered store offer, the order captures the offer’s formula, coefficients and wallet currency. Customer-funded stages use that formula to price measured provider usage. A stage configured for formal result acceptance uses `resultPricing.kind = "tokens"`. Acceptance releases the file with zero additional payment. A standalone workflow without a store offer can instead use its own stage rate. A multiplier of zero makes that workflow free for the customer.

The reference wallet top-up package has a Product → Attribute link with variant `wallet-topup-rate` for its credited currency. Buyers approve the stage rate before paid work starts. The wallet reserves the estimate for each call and settles the measured cost. Optional `maxRunAmount` limits a single call. Store-funded stages can also have a stage-wide limit.

See the [CRM workflow contract](../../README.md#store-workflows).
