---
id: design-to-implementation
description: The build order from an approved product page to a working module, and why the Studio stage exists between them.
---

# From a designed page to a working module

Product surfaces move from an approved Workspace design to a working
Storybook composition. Implement the surface in `libs/modules` only after
approval in Storybook.
Reviewing the composition with fixtures lets the team correct component
ownership, layout, and interaction before debugging SDK reads, session scope,
and persisted state.

## 1. Workspace design

Draft and agree the page in `apps/studio/workspace/products/<layer>/<product>/website`.
Choose the components and styles needed to express the design. Tailwind and
framework components are optional in Workspace. This stage establishes the page,
its states, and the user journey.

## 2. Studio composition and review

Map every visible field and user action before composing the page. Record the
source field or command, its module, model or relation, the intended public variant,
and the identifiers needed to read the data or run the action. Record both endpoints
for relationships. Give personal views and actions their own components under the
domain that owns the session, data, or command. Supply those components as rendered
JSX slots to layouts and presentation views. For example, an Ecommerce Product
card can expose `progress` and `action` slots. RBAC composes a current-Subject
progress aggregate from the product's related lessons and the Subject's completion
relations, then supplies the rendered progress and Ecommerce Order action. Follow
the [module dependency order](../contracts/engineering/module-dependencies.md).
Ecommerce consumes the slots without importing RBAC.

Read the owning public entries and existing implementations in `libs/modules`.
Reuse their semantics and naming, and give new specialized variants descriptive
names on the owning model or relation. Keep `default` for its existing behavior.
Use a default relation to render its exact linked record and forward supported
slots. A specialized relation needs behavior intrinsic to the association, as
specified by the [frontend component contract](../contracts/engineering/frontend-components.md#functional-widgets-and-presentation-widgets).
Keep the role or purpose stored on a relation distinct from the frontend variant
used to display it.

Map URL identifiers, current-session identity, and relation endpoints separately.
A Host leaf reads the route and forwards explicit identifiers. The owning domain
checks the current Subject and resolves dependent records through their relations.
For an order route, read `orderId` from the URL, look up the order for the current
Subject, then resolve its product from the order line. Check that a requested child
belongs to that product. Exercise missing and foreign identifiers and ineligible
orders alongside the successful path.

Use local fixtures with stable, distinct record IDs and linked endpoints.
Render isolated component stories and a composed story through the public
entries. Verify `data-module`, `data-model` or `data-relation`, `data-variant`,
`data-id`, both endpoint IDs on relation nodes, and DOM parentage. Exercise
navigation and the relevant empty, denied, and successful states. Use the composed
story and its checks to obtain approval for production transfer.

Model projections live under
`apps/studio/modules/<module>/<model>/<layer>/<variant>/`. Automatic model
inventory and coverage exclude relations. Record the associations and their IDs
in the plan and exercise them in Studio through compatible public components and
slots. Add separate relation projections where the existing Studio contracts and
validators support them. The [Studio README](../../apps/studio/README.md) defines
the supported paths and checks. Telegram transport runs separately in
`apps/telegram` and has no business module or Studio projection.

## 3. Production implementation

Transfer the approved composition into `libs/modules`. Keep the field and
action map, model and relation ownership, public variants, and DOM boundaries
from Studio. Replace fixtures with scoped reads and commands through the owning
SDKs. Verify the same journey, including denied requests, against real session
and persisted data.

## Final editorial pass

When the work contains prose intended for a person, apply
`.agents/contracts/editorial-pass.md` as the last content-editing step.
