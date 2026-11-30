# SPS backend implementation

## Operation names and ownership

- Name a function or file for the model or relation and the operation its
  callers perform. Check the name against what it actually selects. For
  example, `selectStoreOfferForProduct` applies to goods and standalone
  services. A filter on an order line's `parentLineId` says which line is
  the main purchase. A store's `primary` variant answers a different question.
- Start at the owning operation. The controller binds the route, its
  middleware and its handler. The service chooses eligible records and
  coordinates writes. The repository implements the query or atomic write.
  Keep a transaction or lock around the full invariant when moving policy
  into a service. Wire dependencies in the owning module's bootstrap;
  `apps/api/app.ts` assembles the modules. For shared literals and helpers
  use the existing home identified by the [code placement contract](code-placement.md).
- Use RBAC Permission records for method-and-route access. Check the actual
  resource owner or service credential at the route that needs it. Before
  adding a global URL rule, trace the mounted middleware and test the route
  with each applicable kind of caller.

## Project data and business rules

- Resolve the active record from the request and its relations. Use a configured
  project default when the caller really needs a default. Verify an explicit
  selection using another store or product. Project UUIDs, example slugs,
  instructions for one product and its expected file format belong in project
  data. For artifacts, use the format selected by the producing operation.
- Trace a configurable rule from its editor through the service that applies
  it. Give the rule one writable source. For example, take an offer's tariff
  from its configured formula and capture the accepted terms on the order.
  Check that changing the formula affects a new order and that an existing
  order retains its agreed terms. Keep transport-specific identifiers at the
  adapter boundary when multiple channels share the operation.
- Distinguish shared schema changes from a repair to one installation's
  records. Use the owning admin or SDK and the standard dump for project data.
  A change to the shared seed or migration path needs a downstream use case
  and a check against data from another project.

## Control flow

Write backend handlers, services, middleware and their tests so a reviewer can
follow what runs, when it stops and which errors it returns.

- Use a loop that states what remains to process. Iterate collections with
  `for...of`, read streams with `while (!chunk.done)`, and use `do...while`
  when the first attempt must run before the next one can be decided. Never
  write `for (;;)`. For a genuinely unbounded worker use `while (true)` and
  make its cancellation or exit path explicit.
- Give every `if`, `else` and loop body braces. Put each return, throw, break,
  mutation and awaited operation on its own line, including in early exits.
- Reserve ternary expressions for a simple choice between two values. Use
  named intermediate values or explicit branches for nested choices,
  side effects, validation and asynchronous operations.
- Complete asynchronous work before constructing a response. Assign awaited
  service and SDK results to named variables, then pass those values to
  `c.json`, `Response`, MCP response helpers or returned objects. Keep
  conditional work inside its branch, preserve existing `Promise.all`
  concurrency, and keep awaits inside the same error and transaction scopes.
- When reviewing a loop change, check empty input, the last item or chunk,
  early errors and resource cleanup. Preserve the order of side effects.
