# sps-generator-plugin

This library was generated with [Nx](https://nx.dev).

## Building

Run `nx build sps-generator-plugin` to build the library.

## Running unit tests

Run `nx test sps-generator-plugin` to execute the unit tests via [Jest](https://jestjs.io).

## Repository generation and Consistency Capture

Generated model and relation targets run Drizzle in the entity repository.
Run the entity's `repository-generate` target after changing fields and commit
its migration files. On deployment, `api:db:migrate` registers the effective
Table and SDK route with Consistency and verifies the installed triggers.
See [the database provider lifecycle](../../../libs/providers/db/README.md).

## Module applications

New module Apps inherit `ModuleApp` from the shared backend API. Their
bootstraps expose `IModuleApp<Apps>`, which extends `IDefaultApp` with the typed
child registry. Shared initialization, route descriptions, mounting and data
tooling stay in the base; domain configuration stays in the owning module.

The module generator inserts its import and entry into `apps/api/app.ts`'s
`apiModules` registry. The API uses this registry for HTTP mounting and Host
resource discovery. Keep this composition point in owned API entrypoints;
no separate module route registration is generated.

Running `module --action=create` again for a module with its own `project.json`
checks the module order and refreshes the generated registries. It preserves
the module's routes, custom Nx targets and Startup code.

## Server service dependencies

Add a new module at its approved position in the
[module dependency order](../../../.agents/contracts/engineering/module-dependencies.md)
before running the module generator. Creating or removing a module, model or
relation refreshes the generated service registries. A registry entry calls
the owner's service factory only when a consumer reads it.

Add a project-specific public method to the entity's
`backend/app/api/src/lib/service/startup/index.ts`. A higher module can call
it with its inferred argument and result types. For example, Agent can call
`this.modules.ecommerce.order.findById({ id })` and use methods added to the
same Order startup class. Inside Ecommerce, Order can call
`this.module.product.findById({ id })`. The generator adds `module` only to
entities with local dependencies and derives its keys from outgoing relations.
Product cannot resolve Order through either registry.

Every entity exports `serviceBootstrap` from
`backend/app/api/src/lib/bootstrap.ts`. For a scoped test, call
`createAppAssembly(({ overrideService }) => overrideService(serviceBootstrap, replacement))`
and pass that assembly to the owner and consumer bootstraps. The service factory
resolves the effective service synchronously. The HTTP controller receives the
same instance when its application starts.

## Upgrading an existing project

The entity's public imports remain the same after the layer split. For example, callers continue importing the model from `@sps/crm/models/step/sdk/model` and the controller from `@sps/crm/models/step/backend/app/api/src/lib/controller`. Projects
that use them with the standard framework implementation can integrate the
upstream changes and refresh the registries. A project with custom flat
implementations or private imports needs to port those changes before it runs
the updated application. Keep existing project-owned Startup files when
integrating the new Singlepage implementation.

Compare the project's version of each affected file to its previous SPS base.
Use the upstream Singlepage implementation and move the project's additions
and replacements into Startup. The paths below are relative to the owning
`libs/modules/<module>/models/<model>` or
`libs/modules/<module>/relations/<relation>` directory.

| Previous location                                                                             | Project extension point and action                                                                                                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `backend/app/api/src/lib/controller.ts` or `backend/app/api/src/lib/controller/index.ts`      | `backend/app/api/src/lib/controller/startup/index.ts` extends the class in `controller/singlepage/index.ts`. Preserve the route handlers and constructor injections. The public `controller/index.ts` exports Startup, and bootstrap imports `./controller`. Remove the old `controller.ts` after merging its code.                             |
| `backend/app/api/src/lib/service/singlepage/<operation>`                                      | Keep reusable operations in Singlepage. Add `backend/app/api/src/lib/service/startup/<operation>` for an independent operation override and have its owner call the effective Startup class.                                                                                                                                                    |
| Columns and foreign keys declared directly in `backend/repository/database/src/lib/schema.ts` | Add or replace the project fields in `backend/repository/database/src/lib/fields/startup.ts`, spreading the fields from `fields/singlepage.ts`. Keep the effective `fields/index.ts` import in `schema.ts` and preserve both endpoint references of a relation.                                                                                 |
| Flat `sdk/client/index.ts` and `sdk/server/index.ts`                                          | Port project methods into `sdk/client/src/lib/startup/index.ts` and `sdk/server/src/lib/startup/index.ts`, importing the parent methods from `../singlepage`. Re-export the effective layer through the package's public `index.ts`. Keep `"use client"` on Client entrypoints and preserve each previous named hook, type and Provider export. |
| `sdk/model/src/lib/index.ts` declares `variants`                                              | Move the framework list to `sdk/model/src/lib/variants/singlepage.ts` and extend it in `variants/startup.ts`. Keep the public `variants` export through `variants/index.ts` and preserve its order and array type.                                                                                                                              |
| Project Markdown or UI variants                                                               | Keep the project files under their existing `frontend/markdown/src/lib/startup/<variant>` and `frontend/component/src/lib/startup/<variant>` directories and preserve their registrations in the layer's `variants.ts`.                                                                                                                         |

Moving a file into a directory changes its relative imports. For example, a
flat Controller that imported `./service` uses `../../service` in
`controller/singlepage/index.ts`. If an operation acquires its own directory,
move its former file to that directory's `index.ts` without leaving the
old same-named file. Use the same public path at existing call sites.

Start from the full CRUD factory in both `sdk/client` and `sdk/server`.
Export one `api`. Add specialized readers and commands to this object in
Singlepage and override individual methods in Startup. Preserve the Provider,
query client, route and request options. A collection uses `api.find` and a
single ID uses `api.findById`. For example, Wallet reads the typed graph at
`GET /api/billing/wallets/populate/{id}` through `api.findByIdPopulate`.
Both model and relation templates re-export the public repository type as
`IModel`. Keep that type when adding operations. When the entity has a
populated reader, declare `export interface IModelPopulate extends IModel`
and add the related model and relation records. The consumer imports
`IModel as ITransaction` and `IModelPopulate as ITransactionPopulate`.
At runtime, preserve all base fields, including Startup additions. Expose a
calculated statement through its own handler and SDK method. Check permission
for each response and exercise the public imports after regeneration.

An older generated public Markdown registry may inherit every effective SDK
variant. Refresh it after the variant split so its default policy uses
`variants/singlepage.ts`. A project key in the Startup SDK list needs an
explicit Startup Markdown policy to publish it. An entity without public content has an empty
public policy map. A Startup `false` entry disables that inherited key, and
removing the entry restores the inherited policy.

Named SDK variant constants follow the same effective Startup export as the
saved variant array. Keep their semantic values stable when reordering or
extending the editor list. Existing records may carry a variant that is absent
from an older list. Add framework values confirmed by schemas, domain operations
or repository snapshots to Singlepage, and keep project values in Startup.
Adding a saved role does not grant guest Markdown access or enable a protected
lifecycle operation.

After porting, rerun the model or relation generator to refresh its registries,
and refresh the [Markdown registries](#markdown-policies). Repeated generation
preserves the existing package and Startup files. Check the effective
Controller and Service wiring using `npm run check:backend-inheritance`, and
run the generator and affected module tests. For every moved schema, run its
`repository-generate` target and compare the migrations against the project's
previous revision. A pure column move produces no new DDL. Keep existing
migration history and data, including project-owned columns. Where framework
and project histories differ, use the
[downstream migration contract](../../../.agents/contracts/engineering/downstream-migrations.md).

## Admin V2 relation forms

The model and relation generators keep `index.ts` and `src/` at the root of
`frontend/component`. The default picker lives in
`src/lib/singlepage/admin-v2/select-input`. A form uses the same component
import as every other variant.

```tsx
import { Component as Currency } from "@sps/billing/models/currency/frontend/component";

<Currency
  variant="admin-v2-select-input"
  isServer={false}
  language={props.language}
  form={form}
  formFieldName="currencyId"
/>;
```

If a project customized the earlier `startup/admin-v2/select-input` files,
keep its implementation and register the component in `startup/variants.ts`
with its matching props in `startup/interface.ts`. Keep that registry safe to
import from a browser. Replace private reader imports and variant-specific
package paths with the standard component import shown above. Keep the
framework Startup registry empty. In older Admin V2 forms that used
`admin-select-input`, check whether a custom picker also needs the
`admin-v2-select-input` key. Legacy Admin still uses its own key.

Regenerate the model and relation twice. Confirm that the existing picker,
project registration and public entrypoint survive. Open an existing relation,
verify both selected IDs, then change a selection and check the PATCH payload.
Reopen the relation and confirm that the new selection is displayed.
Run `npm run check:framework-startup` on the framework distribution only.
Customer installations can have their own variants and business logic.

## Markdown policies

The Markdown entrypoint combines the Singlepage and Startup registries.
Each variant folder under `frontend/markdown/src/lib/<layer>` contains
`index.ts` and `Markdown.ts`. The index exports its public policy when
applicable and exposes the block renderer from `Markdown.ts`. The layer's
`variants.ts` registers those exports. Edit Startup to replace a policy or
renderer by key. Reset Startup to `{ variants: {} }` to inherit Singlepage.

Pass `--publicMarkdown` when creating an entity to generate a public policy.
A new model projects its slug as a heading. A new relation connects the
specified parent and child through the generated foreign keys. These policies
inherit the default presentation for the public keys in the Singlepage SDK
Model list (`sdk/model/src/lib/variants/singlepage.ts`). The public SDK Model
entrypoint exports the effective Startup list for consumers such as Admin and
MCP. A project can add a saved key in `variants/startup.ts`. Its Markdown
renderer belongs in Startup and publication requires an explicit policy in
that layer. Edit `singlepage/default/index.ts` to change the field list or
placement policy.
Entities created without the flag have no public reader. Their `default`
and `hidden` renderers produce no blocks.

Generate and register a named variant with the same entity and layer options
used by the component generator.

```sh
NX_PREFER_NODE_STRIP_TYPES=false npx nx g @sps/sps-generator-plugin:frontend-markdown-variant action-link --module=website-builder --type=model --entity=button --level=singlepage --inherit=action --no-interactive
NX_PREFER_NODE_STRIP_TYPES=false npx nx g @sps/sps-generator-plugin:frontend-markdown-variant default --module=website-builder --type=relation --entity=widgets-to-features --level=startup --no-interactive
```

`--inherit` registers the named variant with the specified Singlepage
variant's existing public policy. Without a policy export, the generator
registers presentation for an existing public key. To publish a new key with
its own rules, export `policy` from the generated index, configure an
authorized guest reader through the owning server SDK, and rerun the
named generator to register it. The generator preserves existing renderer
and policy files. Set a policy key to `false` in Startup to disable it.

Run this command to refresh the registered entities or restore missing policy files.

```sh
NX_PREFER_NODE_STRIP_TYPES=false npx nx g @sps/sps-generator-plugin:content-registries --no-interactive
```

The command refreshes entity entrypoints and module manifests and reports
any legacy backend Startup registry that still needs to move. It also
scaffolds renderers for saved variant keys in the SDK model. The registry
keeps public policies and guest readers under the entity's control. Legacy
flat SDK Model lists, named re-exports, constants and static spreads are
supported. A list that cannot be resolved statically produces an error with
its source path. When an older generated public registry still imports the
effective list, refreshing it after the SDK split binds its inherited default
policy to the Singlepage list. Existing explicit policies, including disabled
Startup keys, and hand-edited renderer files are preserved. Use the same
environment variable for the model and relation generators on Node 24.
