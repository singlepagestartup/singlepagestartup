# Module dependency order

Production code under `libs/modules` follows this order, from consumer to
capability. A module may import itself and modules below it, but never a module
above it.

1. `agent`
2. `host`
3. `analytic`
4. `rbac`
5. `startup`
6. `social`
7. `blog`
8. `ecommerce`
9. `crm`
10. `billing`
11. `website-builder`
12. `knowledge`
13. `notification`
14. `file-storage`
15. `broadcast`

This order applies to backend code, database schemas, SDKs, frontend variants,
imports and reexports, including type-only imports. A type-only edge does not
prove a runtime cycle, but it still crosses the module boundary. An indirect
import through a shared barrel does not exempt an upward dependency. A new
module needs an agreed position before other modules depend on it.

The order restricts dependencies; it does not require a module to use every
lower module. Intra-module dependencies must also avoid circular imports.

Trace persisted identifiers to the model that defines their meaning. A UUID,
JSON property, array or request parameter that the lower service interprets as
a higher model creates a domain dependency even without a TypeScript import
or database foreign key. Keep that association in its higher owner. For
example, CRM can associate its Task with a Billing Transaction and query the
task budget through those associations. Billing can identify its own reservation
and settle it by that ID. A module prefix clarifies a permitted reference and
leaves the dependency direction intact. The import checker cannot establish
ownership of values passed at runtime.

## Ownership and composition

- Social owns profile-to-article relations. Its profile admin can compose Blog
  article readers and editors. Blog owns article content and must not import
  Social profiles or relations. Cross-module UI belongs to its higher consumer;
  a lower component can expose a slot without importing that consumer.
- Host composes lower modules' widgets, including Analytic widgets. Analytic
  does not import Host page, layout or widget implementations.
- RBAC subject operations orchestrate lower domain capabilities with the
  caller's access scope. The global permission resolver retains its narrow
  authorization role; the module order does not move domain rules into it.
- RBAC Execution runs paid CRM work and links its Subjects, CRM task-stage
  state and Billing reservation or payout. Agent transport commands can
  dispatch to RBAC Execution through the RBAC service registry.
- Ecommerce owns the offer-to-funnel link and links between orders, offers,
  order files and CRM task or task-stage rows. The product editor assigns
  its service funnel through the offer relation.
- CRM stores stage instructions, their sequence and each task's state. The
  assigned RBAC Subject runs the decision as an Execution, checks the task
  and assignment revisions, and records the next stage in the same transaction.
  A reply uses the current stage instruction. RBAC links its Executions to the
  stage, Social message and Billing transactions.
- RBAC owns Subject-to-File ownership and creates the link in the transaction
  that saves the private file. File Storage owns bytes and storage metadata.
- `libs/modules/startup` is the project widget module. The `startup` extension
  layer inside packages is a separate inheritance mechanism and does not
  change an import's owning module.

A permitted dependency still goes through the effective service of the
model or relation. Keep foreign repositories, raw tables and database handles
out of the caller. For aggregate reads, follow the
[service and repository boundaries](backend-code-style.md#service-and-repository-boundaries).

## Model and relation ownership

Within a module, `parents-to-children` belongs above the child model. The parent
or a higher consumer composes the relation and child services. The child must
not import that incoming relation, including its SDK or types. Passing the
relation into a child service does not change who owns the operation.

Confirmed compositions include Topic → TopicsToNotifications → Notification,
Form → FormsToRequests → Request, Role → RolesToPermissions → Permission, and
Channel → ChannelsToMessages → Message. Relation schemas may reference both
endpoints to enforce foreign keys; that does not authorize reverse service
imports. Transactional work spanning an association belongs to the higher
owner and must preserve one transaction and the existing lock order.

The dependency checker also checks backend model imports of incoming relations,
including aliases and neutral barrels. It does not infer every model-to-model
hierarchy from names; review direct and transitive service composition separately.

## Applications and infrastructure

`apps/api`, `apps/host`, `apps/mcp` and `apps/telegram` compose the business
modules and are outside this module order. Infrastructure primitives in
`libs/shared` and `libs/providers` must not acquire business orchestration.
Global middleware assembled by the API host is integration code and follows
its documented access, transport and cache contracts.

There is no `libs/modules/telegram` business module. `apps/telegram` remains
the Telegram transport service: it receives updates and publishes the Agent
command catalog. Bot command interpretation and conversations belong to
`agent`; subject-scoped operations belong to `rbac`, records to `social`, and
outbound delivery to `notification`.

## Implementation and review

Run `npm run check:module-dependencies` when reviewing changed module imports.
The check reads the order above, resolves TypeScript aliases and neutral barrels,
and includes type imports and tests. It reports upward edges; it does not prove
that every remaining intra-module graph is free of runtime cycles.

Check each new cross-module import against this order, including schemas,
types, frontend composition and transitive barrel exports. Existing upward
imports are findings, not permission to repeat them. Keep their triggering
behavior and evidence distinct from a proven runtime cycle.

When changing an ownership boundary, update this contract and the affected
module/entity READMEs together. Exceptions require an explicit operator
decision with scope and revisit conditions. The general review workflow is
`.agents/workflows/engineering/review_pr.md`.
