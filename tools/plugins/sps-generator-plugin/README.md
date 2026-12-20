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
inherit the default presentation for persisted public SDK variants. Edit
`singlepage/default/index.ts` to change the field list or placement policy.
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
keeps public policies and guest readers under the entity's control. Use
the same environment variable for the model and relation generators on Node 24.
