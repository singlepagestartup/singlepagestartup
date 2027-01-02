# Develop and review MCP operations

## Choose the owner

| What the change affects                                                      | Where it belongs                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An operation shipped to every SPS project                                    | Put its definition in `apps/mcp/content-management/singlepage/<group>/<operation>/index.ts` and register it in `singlepage/index.ts`. Preserve the published name, schema and result when compatibility is required.                                                                               |
| A project's tool, resource, resource template, prompt or server instructions | Put each project operation in `apps/mcp/content-management/startup/<operation>/index.ts`. In `startup/index.ts`, use `add` for a new key, `override` for an inherited key and `instructions` for additional server guidance. List only project changes so future Singlepage entries are inherited. |
| A business rule shared by API and MCP callers                                | Change the owning model or relation's Startup service. An inherited tool calling its public server SDK picks up a compatible service change. Check local previews separately when they compute a result before calling the API.                                                                    |

When an API route, SDK method or payload changes, trace one call from the
published MCP schema through the handler and the owning server SDK to the
controller and service. Check the result returned to the MCP client. For a
project override that delegates to a base handler, map the arguments and
forward its request context (`extra`). For a direct SDK call, use the caller's
authorization. Both transports use `createMcpServer()`, and the server card
reads the capabilities of the same effective catalog.
The [upgrade guide](../../../apps/mcp/README.md#upgrade-a-project-with-an-existing-mcp-or-api-customization)
identifies each file to adapt. Record any required action for child projects in
the [downstream migration instructions](downstream-migrations.md).

## Document a server SDK method

The developer adding or changing a public server SDK method writes its English
JSDoc `@summary` on the exported API property or the function exposed by a
namespace spread. Describe the caller's task, required scope and outcome.
Distinguish a preview from a write and identify consequential side effects.
Shared factory methods inherit the factory summary. Document aliases and
overrides at their public registration.

Keep payload validation in the owning SDK. For a method that accepts JSON
in `props.data`, expose its schema through the method’s `dataSchema` property
so MCP can validate a preview before reading private attachments.

Run `npm run mcp:sdk:generate` and review the generated changes. Run
`npm run mcp:sdk:check` and inspect the method through `sdk-methods` using
both its name and words from its purpose. See the [SDK documentation example](../../../apps/mcp/README.md#keep-the-index-current).

## Verify the client contract

- For a [generic record schema](../../../apps/mcp/README.md#generic-record-schemas-in-inspector), check both the published JSON Schema and the inferred TypeScript handler arguments. Preserve valid field and filter values when addressing Inspector warnings. Test a nested Startup field with a valid value and an invalid type. Narrow dynamic values or parse them with the entity's SDK schema before use. Changing `any` to `unknown` can break compilation in project overrides even when the JSON payload stays the same.
- For a tool change, list tools through an MCP client, inspect the published schema and annotations, and invoke the tool with those arguments. Check the returned value. When a guide changes, read its tool and resource and check any prompt or server instructions that refer to it. [Definition examples](../../../apps/mcp/README.md#extend-mcp-in-a-child-project)
- For an inheritance change, use one neutral Startup and two versions of the base catalog. Replace one tool in Startup and add another only to the second base. Discover and invoke both with the same Startup. Keep downstream business names, data and workflows in their own project. [Inheritance BDD](../../../apps/mcp/content-management/startup-composition.spec.ts)
- For a transport or capability change, exercise the HTTP and stdio entrypoints and compare the server card with the client's initialization result. [Transport scenarios](../../../tools/dev/mcp-auth.test.ts) and [server card tests](../../../apps/mcp/lib/server-card.spec.ts)
- For an API-backed change, verify the caller's read or write through the mounted controller and effective service. If the tool supports a dry run, check preview and commit separately. [API integration scenario](../../../apps/api/specs/integration/mcp-startup.integration.spec.ts)
