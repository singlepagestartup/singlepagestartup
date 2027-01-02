# SinglePageStartup MCP Server

`apps/mcp` exposes one compact SinglePageStartup content surface to MCP clients. It supports local stdio and remote Streamable HTTP.

The public toolset is intentionally small for AI chat clients:

- `project-guide`
- `content-operations-guide`
- `module-list`
- `model-schema`
- `relation-schema`
- `model-record-count`, `model-record-find`, `model-record-get`, `model-record-create`, `model-record-update`, `model-record-delete-preview`, `model-record-delete-apply`, `model-record-restore`, `model-record-destroy-preview`, `model-record-destroy-apply`
- `relation-record-count`, `relation-record-find`, `relation-record-get`, `relation-record-create`, `relation-record-update`, `relation-record-delete-preview`, `relation-record-delete-apply`, `relation-record-restore`, `relation-record-destroy-preview`, `relation-record-destroy-apply`
- `page-preview`
- `sdk-methods`, `sdk-call`
- `ecommerce-offer-create`, `ecommerce-catalogue-attribute-set`

Generated per-model/per-relation CRUD tools are not part of `apps/mcp`. Select records with explicit selectors such as `{ "module": "blog", "model": "article" }` or `{ "module": "blog", "relation": "categories-to-articles" }`.

For the required read, impact-check, dry-run, commit, and verification procedure, see [`USAGE.md`](./USAGE.md).

## Discover and call server SDK methods

`sdk-methods` searches public server SDK names and English descriptions.
For example, use the following arguments to find how to choose an author.

```json
{ "query": "author profiles", "includeDescriptions": true }
```

Name matches come first. By default a search returns a page of names.
`includeDescriptions` adds a description for each method on that page.
Pass an exact name to see its purpose, tool, arguments and authorization.
The initial tool list stays small because the client requests details on demand.

- The eight standard record operations use the existing model and relation tools.
  For example, `blog.article.create` directs clients to `model-record-create`.
  Its API Permission is unchanged in an employee chat. Delete and destroy keep
  their preview and confirmation steps.
- For other user operations, pass the exact `method` and `props` to `sdk-call`.
  Sign in through the connector. The server verifies the session, binds the
  acting Subject ID and passes the caller's authorization to the SDK. The API
  checks the operation's Permission and any required relationships. An operator
  key alone cannot act as a user.
- Operations that require the native login, credential setup or service
  transport have `tool: null`. Use the indicated transport. Keep passwords,
  provider keys and session tokens out of model arguments.

A failed `sdk-call` reports `ok: false` and includes the HTTP status when the
SDK supplies it. The server marks read-only calls and previews with
`meta.readOnly` and the exact `meta.method`, including on failure. The chat
can repeat a marked read after correcting a conflict. An identical write in
the same turn remains blocked. Check the saved record before deciding what
to change next. Earlier successful calls stay in effect unless explicitly
reversed.

### Example from My publications

Use `rbac.subject.createArticle` for articles that need an author selection,
a draft or a body of Website Builder widgets. The older
`rbac.subject.blogModuleArticleCreate` publishes immediately under the caller's
personal profile and cannot assemble these widgets.

1. Inspect `rbac.subject.articleWorkspace` and `rbac.subject.createArticle`
   with `sdk-methods`. Call the workspace to list the signed-in user's profiles.

   ```json
   { "method": "rbac.subject.articleWorkspace", "props": {}, "dryRun": false }
   ```

2. Choose a returned profile. If the intended author is unclear, ask the user.
   Pass `socialModuleProfileId` and `data` to `rbac.subject.createArticle`.
   Use a fresh UUID for `data.requestId` and reuse it for retries. This creates
   a draft with a title, optional subtitle and public TipTap introduction.
   Add body sections with `rbac.subject.createArticleWidget`. Set each
   placement's `orderIndex` and `visibility` explicitly. Inspect
   `rbac.subject.socialModuleProfileFindByIdBlogModuleArticleFindByIdWidgetPlacementFind` to verify the result. Call
   `rbac.subject.updateArticle` with `data.status` set to `published` only when the author requests publication.
3. Preview the arguments with `dryRun: true` (the default). This checks the
   session, argument names and supported input schemas. It does not execute
   the operation or establish access to a profile. Use `dryRun: false` for
   reads and the approved write. Check the result in `articleWorkspace`
   with the same profile ID and the returned article ID.

For SDK File inputs, send `{fileName, mimeType, contentBase64}` or select a
photo supplied with the current request with `{attachment: 1}`. Count only
images, starting at one. An HTML file has no image number. A follow-up can
reuse a photo from the sender or a generated image from the employee’s reply
in the same thread. The chat verifies the source and passes its message and
image IDs to the connector. The Subject SDK retrieves
the requested file under the sender's session on execution. Use `rbac.subject.uploadArticleFile` with `purpose: "material"`
for carousel photos. Draft photos require the author’s session. Only use images the
sender explicitly requested.

To use the image from an already published public widget as a cover, call
`rbac.subject.updateArticleCover` with the profile ID, article ID and
`data: { fileStorageModuleFileId }` from that widget. The cover is a separate
public copy. Use this method for the cover even if the caller can edit file
relations directly. Check the article workspace for the new cover and the
original widget, then call `host.page.resolvePageSeo` with the localized
path in `props.url` to verify the title, description and link preview.
The standard Russian article path is `/ru/blog/articles/{slug}`.

To edit an offer, search for `AttributeSet` and inspect
`rbac.subject.ecommerceModuleStoreFindByIdOfferFindByIdAttributeSet`.
The same tool passes the store ID, offer ID and attribute data to that SDK
method. The API verifies the caller's management rights and the parent store.

### Keep the index current

The developer adding or changing a server SDK operation owns its English
JSDoc `@summary`. Explain when to choose it, what it returns or changes, and
any consequential side effects. Mention the scope or a similar method when
that helps the caller choose. Keep credentials and private examples out of
these public descriptions.

Put the comment on the property in the public `api` object. When the SDK
spreads a namespace, put it on the exported function, as in
[publications.ts](../../libs/modules/rbac/models/subject/sdk/server/src/lib/singlepage/blog-module/publications.ts).
The shared CRUD factory supplies its own descriptions. Give each specialized
alias and each Startup replacement its own summary.

For a write with a JSON payload, attach the SDK Model schema to the exported
method, for example `updateArticle.dataSchema = articleUpdateSchema`. Use the
same schema to parse `props.data` in the SDK. The connector checks it before
resolving attachments for both previews and writes. A Startup replacement
supplies its own schema. The API still checks the request and its permissions.

Add `@mcpReadOnly` to an SDK method only after verifying that it has no
side effects. The chat can then call it again after a write to check the
result under the current session. A successful preview also permits another
preview. Unmarked operations retain duplicate write protection.

```ts
/** @summary List the caller's author profiles. Select one to read its articles and drafts. */
export function articleWorkspace(props: IRequest & IPublicationSelection) {
  return request<IPublicationWorkspace>(articleWorkspacePath(props), props);
}
```

Run `npm run mcp:sdk:generate` after changing exports, arguments or summaries.
Review the generated index, session requirements and any nonstandard calling
conventions. The generator rejects undocumented methods. Both
`npm run mcp:sdk:check` and `npm run lint` detect a stale index and compare
the catalog with the installed SDK functions.
Run `npx jest --config apps/mcp/jest.config.ts --runInBand` and exercise the
action against the API under the intended role.

`npm run mcp:sdk:measure` compares the actual tool list with in-memory
prototypes that register each SDK method separately. It counts serialized
function definitions and selected discovery responses using `o200k_base`.
The prototypes use only top-level argument shapes. A long SDK method name
may trigger a warning during prototype registration. The installed adapter
carries the name as a string argument. This offline estimate excludes
conversation history and provider-specific formatting and tokenization.

## Page preview scope

`page-preview` finds content records by URL through Host Page → Pages-to-Widgets
→ Host Widget → Widgets-to-External-Widgets → the linked module's Widget.
It forwards caller authorization through the SDKs and returns candidates with
their record and relation IDs. It performs no writes. Target text or an explicit
Widget ID filters the candidates; several matches remain ambiguous.

For a module Widget with `widgets-to-website-builder-module-widgets`, the preview
also includes its linked Website Builder content Widgets, in relation order.
This is one additional composition edge. The preview does not recursively
enumerate every relation in every module. Other registered associations,
including CRM and Social relations, use `relation-schema` and
`relation-record-*` with explicit module/relation selectors.

## AI Guidance Delivery

The MCP server delivers project knowledge without requiring the client to read
the repository filesystem:

- MCP `initialize` returns concise server `instructions` with the project
  boundary, model/relation principles, page graph, source-code boundary, and
  verified mutation protocol.
- `project-guide` and `singlepagestartup://project-guide` return the complete structured
  project architecture, task-routing, content-composition, documentation-order,
  and non-negotiable-rule guide.
- `content-operations-guide` and
  `singlepagestartup://content-operations-guide` return the complete structured
  mutation, ambiguity, read-back, comparison, and reporting contract.
- `solve-singlepagestartup-task` is an MCP prompt that applies both guides to a
  concrete task.
- Every create, update, delete, restore and destroy tool repeats the
  critical same-connector, read-back, comparison, and `UNKNOWN` rules in its
  tool description.

Client support varies. A client may ignore MCP server instructions or not expose
resources/prompts to its model. The read-only guide tools and mutation tool
descriptions provide the same critical context through the universally used
MCP tool surface.

## Extend MCP in a child project

The framework registers its tools, resources and prompts in
`apps/mcp/content-management/singlepage/index.ts`. Each operation has a stable
import under `singlepage/<group>/<operation>/`. The project exports its additions
and replacements from `apps/mcp/content-management/startup/index.ts`.
The server composes both lists before connecting a transport. An empty Startup
inherits the whole framework catalog. A project that replaces one tool also
inherits tools added by later framework versions.

Put each project operation in its own folder. For example, a project can
expose a different argument for an existing read and delegate to the base
handler. The following file is `content-management/startup/model-record-get/index.ts`:

```ts
import { z } from "zod";
import { defineTool } from "../../registrations";
import { modelRecordGetTool } from "../../singlepage/models/model-record-get";

export const projectRecordGet = defineTool(
  modelRecordGetTool.name,
  {
    ...modelRecordGetTool.config,
    description: "Read a model record by its recordId.",
    inputSchema: { module: z.string(), model: z.string(), recordId: z.uuid() },
  },
  ({ module, model, recordId }, extra) => modelRecordGetTool.handler({ module, model, id: recordId }, extra),
);
```

In this project, clients now send `recordId` when they call `model-record-get`.
The inherited handler still receives `id` and the caller's request context.
To change only the description, spread the base configuration, set
`description`, and pass the base handler unchanged.

A handler that keeps session state can use `{ createHandler() { … } }` as its
handler argument. Each server calls the factory at registration time. Passing
that same handler object to a metadata-only replacement preserves this lifetime.

A new tool can live in `content-management/startup/format-label/index.ts`:

```ts
import { z } from "zod";
import { defineTool } from "../../registrations";

export const formatLabel = defineTool(
  "format-label",
  {
    description: "Trim surrounding spaces from a label.",
    inputSchema: { label: z.string() },
    annotations: { readOnlyHint: true },
  },
  ({ label }) => ({ content: [{ type: "text", text: label.trim() }] }),
);
```

Connect both entries in `content-management/startup/index.ts`:

```ts
import type { IMcpStartup } from "../types";
import { formatLabel } from "./format-label";
import { projectRecordGet } from "./model-record-get";

export const startup: IMcpStartup = {
  add: [formatLabel],
  override: [projectRecordGet],
  instructions: ["Use format-label when the caller asks to trim a label."],
};
```

`add` requires a new key. `override` requires an existing Singlepage key and
keeps its position in discovery. Removing a replacement restores the current
framework version after restart. Tools and prompts each have their own name
space. A fixed resource keeps its name and canonical URI. A resource template
is identified by its registration name. Names within the resource catalog and
literal URI patterns must be unique. A collision stops server creation and
identifies the conflicting entry.

`defineResource`, `defineResourceTemplate` and `definePrompt` live alongside
`defineTool` in `content-management/registrations.ts`. Use the SDK
`ResourceTemplate` for parameterized URIs. Put additional server instructions
in the Startup list in reading order. To update a guide for clients that use
different discovery channels, publish its tool and resource from the same
project guide data. Review prompt text and tool descriptions that name a tool
or show its arguments.

### Generic record schemas in Inspector

`model-record-*` and `relation-record-*` share one input schema per operation
across entities. Use `module-list` to find an entity and `model-schema` or
`relation-schema` to see its writable fields, including Startup additions.
The module directory lists `restore` and `destroy` once under
`data.additionalOperations` to keep the catalog within the response budget.
Each entity schema lists its complete set of operations.

By default, `find`, `get` and `count` read active records. Set `deleted` to
`"only"` to use the collection's `/trash`, `/trash/:id` and `/trash/count`
routes. Access follows the caller's role grants for those paths. The
[deletion and recovery procedure](USAGE.md#delete-restore-and-destroy)
covers the separate confirmation steps for deletion and permanent removal.

Inspector may flag two parts of `tools/list` under **Schema portability**.

- For create and update, `data` is an object. Its `additionalProperties: {}`
  allows each field to hold any JSON value. A field can hold a string, a
  number or a nested object. Requiring every field to be an object would
  reject valid records.
- For find and count, a filter value can be a string, number, boolean, `null`,
  an array of those primitives or an object. Some clients expect a single
  type where the generated schema lists several.

Check the affected client with a representative payload. For an ordinary
record write, use `dryRun: true` to check the data against the selected
entity's SDK schema. Updates validate only the supplied fields. A successful
preview leaves API permissions and service behavior untested.

### Upgrade a project with an existing MCP or API customization

Compare your project's overrides with the upstream changes before restarting
MCP. The API and SDK paths below are relative to the owning
`libs/modules/<module>/models/<model>/` or `libs/modules/<module>/relations/<relation>/`.

| What changed                                                                                                   | Where to adapt the project                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project tools were registered directly in `apps/mcp/actions.ts` or the former `apps/mcp/content-management.ts` | Move each project definition into `apps/mcp/content-management/startup/<operation>/index.ts`. Register it once in `startup/index.ts` using `add` or `override`. Remove the old project-specific registration calls. Both HTTP and stdio use `createMcpServer()`.                                                                                                                                                                                                                                |
| A project changed global instructions, a tool description, a guide or a prompt                                 | Move the global addition into `startup.instructions`. Put tool descriptions in the corresponding tool definition. Replace a guide's tool and resource together when their common content changes. Replace a prompt under its original name.                                                                                                                                                                                                                                                     |
| A service changes a business rule but keeps its public request and response contract                           | Put the rule in the owning model or relation's `backend/app/api/src/lib/service/startup/`. Keep its controller and module bootstrap wired to the effective service. Existing MCP reads and writes through that SDK pick up the rule. Check local previews separately for operations that validate or compute a result before making an API request.                                                                                                                                             |
| An API route, SDK method, argument or response changes                                                         | Follow the entity's `backend/app/api/src/lib/controller/index.ts` export. If it exports `./startup`, put the project route change in `controller/startup/`. Update the affected types in `sdk/model` and the project method in `sdk/server/src/lib/startup/`. In the Startup MCP tool, map the published arguments to the new SDK request and map its result back to the client contract. If the MCP contract also changes, update the tool schema, description, clients and examples together. |
| A project exposes a new business operation                                                                     | Add the operation to the owning API and public server SDK. Publish a Startup tool that calls that SDK with caller-scoped options. Generic tools discover model and relation SDKs. A named custom SDK method needs an explicit tool definition to appear in `listTools`.                                                                                                                                                                                                                         |
| Project tests expect project-specific tools in the framework baseline                                          | Keep the upstream baseline pointed at empty Startup. Exercise the project catalog through a client in the project's own tests.                                                                                                                                                                                                                                                                                                                                                                  |

If the new framework catalog introduces a tool with the same name as a project
`add`, startup reports the duplicate. Use `override` to keep the project tool
under that name, rename the project addition to publish both tools, or remove
the addition to adopt the framework tool.

After upgrading, restart MCP and reconnect the clients. Through both stdio and
HTTP, list tools and call one project replacement and one newly inherited
framework tool. Check their argument schemas and returned values. Read any
changed guide through its tool and resource, and inspect instructions on
initialize. Check the public server card for the advertised capability
categories. For a tool that calls a changed API, use an ordinary authorized
caller and verify the resulting data through the public SDK.

## File Uploads

Use the same compact `model-record-create` tool for files. For `file-storage.file`, MCP supports two upload forms:

Public URL:

```json
{
  "module": "file-storage",
  "model": "file",
  "dryRun": false,
  "data": {
    "url": "https://example.com/cover.webp",
    "adminTitle": "Cover image",
    "alt": "Cover image description"
  }
}
```

Generated/local client file as base64:

```json
{
  "module": "file-storage",
  "model": "file",
  "dryRun": false,
  "data": {
    "fileName": "cover.webp",
    "mimeType": "image/webp",
    "contentBase64": "<base64-without-data-url-prefix>",
    "adminTitle": "Cover image",
    "alt": "Cover image description"
  }
}
```

Do not pass ChatGPT/Claude sandbox paths such as `/mnt/data/cover.webp`; the SinglePageStartup server cannot read files from the model provider's container. Encode the generated file as base64 or provide a publicly reachable URL.

A base64 upload travels inside the tool call, so the whole call has to fit in `MCP_SERVICE_HTTP_MAX_BODY_BYTES` (4 MiB by default). Larger files need a public URL or a higher limit.

## Local Development

Run stdio for local MCP clients that launch the process:

```bash
npm run mcp:start
```

Run Streamable HTTP locally:

```bash
npm run mcp:http
```

Local HTTP defaults to `http://127.0.0.1:3001/mcp`. `npm run mcp:http` loads `apps/api/.env` outside production, which is where a local process gets `RBAC_SECRET_KEY` for the fallback. For Inspector/debugging with the static RBAC fallback:

```bash
MCP_SERVICE_ALLOW_RBAC_SECRET_FALLBACK=true RBAC_SECRET_KEY=<secret> npm run mcp:http
```

Then pass `X-RBAC-SECRET-KEY: <secret>` in the MCP client headers. This fallback is for local/private debugging only.

To test the OAuth/Bearer flow locally without console commands, start `npm run mcp:http` and open:

```text
http://127.0.0.1:3001/authentication/oauth
```

Opening `http://127.0.0.1:3001/` redirects to this page. `/mcp` remains the authenticated protocol endpoint for MCP clients.

The page registers a local OAuth client, generates PKCE, redirects to the MCP consent and sign-in steps, exchanges the authorization code for an MCP access token, and can run an MCP `initialize` smoke test with `Authorization: Bearer ...`.

For MCP Inspector with Streamable HTTP OAuth:

```bash
npm run mcp:inspector:http
```

The command loads `apps/mcp/inspector.config.json`, so Inspector already
contains the `singlepagestartup` Streamable HTTP server at
`http://127.0.0.1:3001/mcp`. Start `npm run mcp:http` separately before
connecting. Keep custom auth headers empty for OAuth. Inspector should open
`/oauth/authorize`, store the MCP access token, and attach
`Authorization: Bearer ...` automatically on the next connection attempt.

For an integrated local check, run Host, API, MCP HTTP and Inspector as
separate processes. If the API uses a non-default port, set `API_SERVICE_URL`
in the MCP process to that running API origin. Keep the MCP bind address,
public resource URL and Inspector connection URL consistent when changing the
MCP port. Use the connected development database and the configured OAuth
store. Record each process and its listening port. When stopping the local
stack, stop the processes launched for that check and verify that their ports
are no longer listening.

Check that `/mcp` returns 401 for a missing or invalid bearer. Read the OAuth
discovery documents and verify that the resource and authorization URLs point
to the running MCP instance. In Inspector, complete OAuth without custom auth
headers, list tools and issue a read-only model record count or find request
against the development API. Confirm the result succeeds after the login.
A static RBAC fallback check verifies a separate authentication path.

Inspector caches OAuth clients and tokens by server URL. If an older deployment
has already deleted its registration, clear that server's OAuth credentials in
Inspector and register again. For `Invalid client or redirect_uri`, also
check that the callback URL exactly matches the registered redirect URI.
Inspector versions with server-side storage retain credentials across browser
reloads and process restarts. Clearing browser session storage alone may not
reset them. Once sign-in succeeds, this server keeps the registration
independently of token expiry.

## Generated Project Client Configs

MCP connections are local checkout settings, excluded from Git. `up.sh` and
`create_env.sh` leave them unchanged. Generate them explicitly with
`npm run mcp:clients:generate -- --client <client>` after configuring the project's deployed endpoint.
The tracked `*.example` files contain shared defaults without server addresses.
For Codex profiles without an MCP connection, copy
`.codex/config.toml.example` to `.codex/config.toml`.

Successful `tools/deployer/mcp.sh up` exports a public connection bundle under
`.artifacts/mcp-client-configs/<client>`, or `MCP_CLIENT_CONFIG_OUTPUT_DIR` when supplied.
It does not edit the active client configs in the checkout.

For a project named `example-project`, configure the deployer as follows.

```dotenv
GITHUB_REPOSITORY=owner/example-project
DOMAIN=example.org
MCP_SERVICE_NAME=mcp
MCP_SERVICE_SUBDOMAIN=mcp
MCP_CLIENT_OPENCODE_VERSION=auto
```

With `origin` set to the downstream repository `owner/example-project`, the
connector is named `example-project-production` and points to
`https://mcp.example.org/mcp`. Preview deployment uses the deployer's actual
domain and a separate `<repo-name>-preview` connector. A deployment passes its
computed HTTPS endpoint to the generator, so client configuration matches the
service address. Name resolution uses `--repo-name` when supplied, then the
checkout's `origin`. Deployment/process repository settings are a fallback for
exports without a Git checkout. The endpoint remains a separate setting: use
the client's domain, not the framework's server address. When the deployment
repository differs from the resolved checkout name, generation stops before
writing connections. Update the project's deployment settings or pass its
endpoint explicitly with `--remote-url`.

| Client            | Active local file or exported sample                                | Transport format                                                  |
| ----------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Claude Code       | `.mcp.json`                                                         | `mcpServers.<name>`, `type: http`                                 |
| Codex             | `.codex/config.toml`                                                | `[mcp_servers."<name>"]`, `url`                                   |
| Kimi Code 2.x     | `.kimi-code/mcp.json`                                               | `mcpServers.<name>`, `url`; strict JSON                           |
| MiMo Code         | `.mimocode/mimocode.json`, or an existing project JSON/JSONC config | `mcp.<name>`, `type: remote`                                      |
| OpenCode V1 / V2  | Existing `opencode.json[c]` project file                            | V1 `mcp.<name>`; V2 `mcp.servers.<name>`                          |
| Cursor            | `.cursor/mcp.json`                                                  | `mcpServers.<name>`, `url`                                        |
| VS Code / Copilot | `.vscode/mcp.json`                                                  | `servers.<name>`, `type: http`                                    |
| Muse Code         | Exported `muse/settings.json`; merge into user settings             | `schema_version: 1`, `mcpServers.<name>`, `type: streamable-http` |
| DeepSeek Harness  | Exported `deepseek/mcp-client.yaml`; import into a Cordis scope     | `@deepseek-ai/dsh-mcp-client`, `transport: streamable-http`       |

`auto` retains the format of an existing OpenCode MCP configuration. For a new
config it detects `opencode --version`, falling back to V2 when detection is
unavailable. Set `MCP_CLIENT_OPENCODE_VERSION=1` or `2` to choose the format for
a new file. An existing config with a different format requires migration
before applying that override; the generator does not migrate other OpenCode
settings.

The client generator runs on Bun and uses its built-in TOML parser without
additional npm dependencies. The project dependency and CI use Bun 1.5.0. The
launcher disables automatic `.env` loading; only the existing process variables
and selected deployer file determine client settings.

Regenerate the files without deploying:

```bash
npm run mcp:clients:generate -- --client codex
```

Or supply the endpoint explicitly:

```bash
npm run mcp:clients:generate -- --client kimi --remote-url https://mcp.example.org/mcp
```

The URL resolution order is `--remote-url`, process `MCP_SERVICE_PUBLIC_URL`,
deployer `MCP_SERVICE_PUBLIC_URL`, then the deployer's subdomain and domain.
`MCP_SERVICE_URL` is the internal API-to-MCP address and is not a client URL.
The generator prints setup commands when run without `--write-clients`.

Omitting `--client` exports separate samples for every supported client; it
never activates all client files in the checkout. `--output-dir` also selects
export-only mode, with one subdirectory per client. `muse` and `deepseek`
always export samples and never edit user settings or Cordis patches.

Generation initializes missing client files from their adjacent `*.example`
when present. Existing client files retain other servers, settings and comments
outside the updated server entry. JSON client entries with the generated name
are replaced; Codex updates that server's URL. Invalid configuration aborts
generation before any client file is written. Repeat runs with the same inputs leave the files
unchanged. Generated remote entries contain public URLs and OAuth settings,
without RBAC secrets or bearer tokens. Generated active files, including all
supported OpenCode JSON/JSONC locations, are ignored; the shared Codex defaults
and empty JSON examples remain tracked. For existing downstream checkouts that
already track these active files, preserve local settings and remove those paths
from the Git index with `git rm --cached -- <path>`. Remove any inherited
framework connection from the local client configuration before authenticating
to the project's own server.

`mcp.sh up` validates generation with `--check-clients` before DNS changes,
image pulls, or MCP playbooks. It exports the bundle after deployment succeeds.

Authenticate from the project root after generation:

```bash
opencode mcp auth example-project-production
codex mcp login example-project-production --scopes mcp:content
```

Claude Code uses `/mcp`; Cursor and VS Code use their MCP settings. Sign in with
the deployed project's account. Generation configures the connection; each
client stores its own OAuth session. ChatGPT and Claude web connectors are
configured in their UI with the same HTTPS URL.

GitHub Actions exports an `mcp-client-configs` artifact after successful MCP
deployment. It contains only generated public connector entries. OpenCode bundle format
uses the explicit version setting or installed CLI version, falling back to V2;
exports never parse unrelated active editor configs. It does not include existing client
credentials or change repository files remotely. To generate the merged files
in a developer checkout, run `npm run mcp:clients:generate -- --client <client>` there. The
`MCP_CLIENT_CONFIG_OUTPUT_DIR` environment variable or `--output-dir` option
selects an export directory instead of the checkout.

Validate the generator and bootstrap/deployment hooks with:

```bash
npm run mcp:clients:test
```

## Client compatibility

Checked: 2026-11-02. Configuration support belongs to the agent application,
not the model vendor. These MCP files do not select or pin a model. Model API
credentials, tool-calling support and provider-specific behavior are separate.
There is no claim that every current model has passed a live tool-call test.

- **Anthropic / Claude Code:** requires `type: http` for a URL in `.mcp.json`.
  The installed 2.1.281 CLI recognizes the generated entry as pending project
  approval. Prefer local-scope `claude mcp add --transport http ...` when also
  using Muse in the same checkout. [Claude MCP reference](https://code.claude.com/docs/en/mcp).
- **OpenAI / Codex:** uses TOML rather than `.mcp.json`; project settings require
  workspace trust. TOML output is validated locally. The bundled Codex
  0.166.0-alpha.5.1 MCP listing did not enumerate the isolated project entry;
  native project discovery and live OAuth remain unverified here.
  [Official OpenAI MCP documentation](https://developers.openai.com/codex/mcp/).
- **Moonshot / Kimi Code:** 2.x uses `.kimi-code/mcp.json`, unlike the older
  Python `kimi-cli` setup. The generator emits URL-only HTTP entries and
  refuses comments or trailing commas in this strict JSON file. Native 2.4.1
  completed ACP initialization and opened a session with the generated project
  configuration and an isolated dummy provider; no prompt/model request was
  sent. Workspace trust and `/mcp-config login <name>` are still required for
  authenticated tools. The earlier client incident cannot be attributed to a
  specific cause without its version and error. [Kimi MCP reference](https://www.kimi.com/code/docs/en/kimi-code-cli/customization/mcp).
- **Xiaomi / MiMo Code:** has its own project config and an OpenCode-V1-style
  MCP map, even when OpenCode V2 is installed. Its adapter preserves provider
  settings and JSONC comments; native startup and OAuth were not run.
  [MiMo MCP reference](https://mimo.xiaomi.com/mimocode/mcp-servers).
- **Meta / Muse Code:** a project `.mcp.json` accepts `streamable-http`, while
  Claude requires `http`. Do not copy the Claude sample into a shared Muse
  project. Muse OAuth login currently requires a matching entry in
  `$XDG_CONFIG_HOME/muse/settings.json` (default `~/.config/muse/settings.json`),
  including `schema_version: 1`. Merge the exported sample without replacing
  existing settings, then run `muse mcp login <name> --scope mcp:content`.
  The sample makes the server optional. Native startup/OAuth remain unverified.
  [Muse MCP reference](https://meta-models.github.io/muse-code-sdk/next/guides/extend/mcp-servers/).
- **OpenCode:** the installed 2.0.24 CLI read the generated V2 config through
  `opencode debug config` using an isolated local service. No model request or
  production MCP login was made. [OpenCode MCP reference](https://opencode.ai/v2/docs/mcp-servers/).
- **DeepSeek:** its models can use the chosen host's MCP adapter through
  [documented Claude Code/OpenCode integrations](https://api-docs.deepseek.com/guides/coding_agents/).
  Native DeepSeek Harness instead consumes a Cordis plugin entry. Its sample
  keeps the namespace within 32 allowed characters and uses
  `failOnStartupError: false`. Import it into the intended plugin scope and
  supply project authentication separately; automatic OAuth is not generated
  or verified. [Native Harness reference](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/mcp/mcp-client/README.md).

The regression suite checks native output formats, per-client isolation,
strict Kimi JSON, separate Muse/Claude samples, repository-name constraints and
unchanged local client files during bootstrap/deployment. These checks do not
replace an authenticated `initialize`, `tools/list` and read-only tool call
against the project's deployed endpoint in each selected client.

## Codex Client Setup

Codex uses `.codex/config.toml` in a trusted project. The generated remote entry
is ready for `codex mcp login`; `.mcp.json` alone does not configure Codex.
The commands below also support manual registration through the client's CLI.

Print repo-derived Codex and Claude setup commands:

```bash
tools/mcp/setup-project-mcp.sh
```

To apply client configuration from the helper, pass a real production URL:

```bash
tools/mcp/setup-project-mcp.sh --remote-url "https://mcp.<domain>/mcp" --apply-codex
```

Register the local Streamable HTTP server:

```bash
REPO_NAME=$(.claude/helpers/get_repo_name.sh)
codex mcp add "${REPO_NAME}-local" --url http://127.0.0.1:3001/mcp
codex mcp login "${REPO_NAME}-local" --scopes mcp:content
```

Register the deployed remote server:

```bash
REPO_NAME=$(.claude/helpers/get_repo_name.sh)
codex mcp add "${REPO_NAME}-production" --url "https://mcp.<domain>/mcp"
codex mcp login "${REPO_NAME}-production" --scopes mcp:content
```

Check active Codex MCP servers:

```bash
codex mcp list
```

Restart Codex Desktop or open a new session after adding or logging in to a server so the tool list is reloaded.

## Claude Client Setup

Claude UI and Claude Code use different MCP setup paths.

For Claude UI / Claude Desktop remote connectors, add a custom connector:

1. Open `Customize -> Connectors`.
2. Click `+` and choose `Add custom connector`.
3. Use name `<repo-name>-production`, for example `singlepagestartup-production`.
4. Use URL `https://mcp.<domain>/mcp`.
5. Leave advanced OAuth Client ID/Secret empty.
6. Click `Add`, then `Connect`, and sign in with SinglePageStartup email/password.
7. Enable the connector in a chat via `+ -> Connectors`.

Remote connectors are reached from Anthropic cloud infrastructure, so `http://127.0.0.1:3001/mcp` does not work for Claude UI. Use the public HTTPS endpoint.

For Claude Code CLI with the deployed remote server:

```bash
REPO_NAME=$(.claude/helpers/get_repo_name.sh)
claude mcp add --transport http "${REPO_NAME}-production" "https://mcp.<domain>/mcp"
```

For Claude Code CLI with the local server:

```bash
REPO_NAME=$(.claude/helpers/get_repo_name.sh)
claude mcp add --transport http "${REPO_NAME}-local" http://127.0.0.1:3001/mcp
```

`claude mcp add` only registers the server. Start Claude Code, run `/mcp`, select the server, and authenticate there. Claude should open the OAuth login page; if it does not, open the URL it prints manually.

Generation adds `<repo-name>-production` to `.mcp.json` and preserves local
entries. The legacy `--write-project` option adds a local stdio entry named
`<repo-name>`; it does not configure the other clients.

To apply Claude Code configuration from the helper, pass a real production URL:

```bash
tools/mcp/setup-project-mcp.sh --remote-url "https://mcp.<domain>/mcp" --apply-claude
```

## Remote Connector

Deployed remote MCP is served as:

```text
https://mcp.<domain>/mcp
```

Use that URL as the remote MCP connector URL in ChatGPT or Claude. Production auth is OAuth/Bearer: the connector opens `/oauth/authorize`, the user signs in with their SinglePageStartup email/password, and MCP issues an MCP-bound access token. MCP tools then call `apps/api` with the authenticated caller's `rbac.subject` authentication JWT.

Public metadata endpoints:

```text
https://mcp.<domain>/.well-known/oauth-protected-resource
https://mcp.<domain>/.well-known/oauth-protected-resource/mcp
https://mcp.<domain>/.well-known/oauth-authorization-server
https://mcp.<domain>/.well-known/oauth-authorization-server/mcp
```

The `/mcp` suffix variants are intentionally supported for clients that resolve OAuth metadata for the exact protected resource URL.

## OAuth Scopes and Consent

MCP advertises one OAuth scope, `mcp:content`, for connecting to the project.
Every API operation uses the authenticated subject's RBAC permissions,
including separate grants for reading deleted records, restoring them and
destroying them. Delete and destroy each require their own preview and
confirmation token. The API checks the current permission again on apply.

The authorization page first shows the application name, client id and callback
address. Continue opens the SinglePageStartup sign-in form; Cancel returns
`error=access_denied` and the state to the registered callback. Both pages
refuse to render inside a frame.

Dynamic registration accepts an `https` callback or an `http` callback on
`localhost`, `127.0.0.1` or `[::1]`, without a fragment, credentials, whitespace
or non-ASCII characters. Authorization matches the registered address exactly,
except that a native HTTP loopback callback may use a different port on the same
host. The path and query must match; `localhost`, `127.0.0.1` and `[::1]` are not
interchangeable. HTTPS callbacks remain exact. Code exchange must use the exact
callback from that authorization request, including its port.

### Token lifetimes and refresh

API and MCP use the same RBAC settings:

| Setting                                      | Default | Use in MCP                     |
| -------------------------------------------- | ------- | ------------------------------ |
| `RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS`         | `3600`  | Maximum access-token lifetime  |
| `RBAC_JWT_REFRESH_TOKEN_LIFETIME_IN_SECONDS` | `86400` | Maximum refresh-token lifetime |

MCP tokens cannot outlive the corresponding signed RBAC JWT. MCP stores the
RBAC refresh token on the server. When a connector refreshes its MCP token,
MCP calls `rbacSubjectApi.authenticationRefresh` to obtain a new RBAC pair,
then issues a new MCP pair mapped to the same subject. A failed RBAC refresh
requires signing in again with the existing client registration.

A new, unused client registration lasts 24 hours. At most 1000 registrations may
be pending; concurrent requests share this limit in Redis. A successful sign-in
removes the registration's expiry and releases its pending slot. The client id
and any client secret then survive token expiry and MCP process restarts. They
identify the connector and do not grant access without a valid user session.
An abandoned setup must register again after its pending registration expires.
The bounded pending index is retained without a TTL; registration prunes expired
entries, and completing sign-in removes its entry.

Authorization codes and MCP refresh tokens are consumed atomically, including
across processes using Redis. Concurrent exchanges of one token cannot both
succeed. `MCP_SERVICE_OAUTH_AUTH_CODE_TTL_SECONDS` still controls the separate,
short-lived authorization code (300 seconds by default).

After upgrading from the previous implementation, reconnect existing OAuth
clients: their stored refresh records do not contain an RBAC refresh token.
Replace custom `MCP_SERVICE_OAUTH_ACCESS_TOKEN_TTL_SECONDS`,
`MCP_SERVICE_OAUTH_REFRESH_TOKEN_TTL_SECONDS` and
`MCP_SERVICE_OAUTH_CLIENT_TTL_SECONDS` settings with the shared RBAC settings
above, with matching values in API and MCP.

SDK requests to `API_SERVICE_URL` reject redirects, even when a caller requests
`redirect: "follow"`. This prevents an API redirect from forwarding a subject
JWT, operator header, password or refresh token. Configure the final API URL;
redirecting aliases will fail. Credentials are automatically added only to the
configured API origin.

## Limits

- `/mcp` refuses a request body larger than `MCP_SERVICE_HTTP_MAX_BODY_BYTES` (4194304 by default) with 413. OAuth endpoints accept up to 64 KiB.
- Each tool call accepts up to 10,000 object keys and array elements in total across its arguments. The MCP server rejects larger calls before schema validation. Split large edits into smaller calls; a base64 file counts as one string but still has to fit the HTTP body limit.
- A Streamable HTTP session idle for `MCP_SERVICE_HTTP_SESSION_IDLE_TTL_SECONDS` (86400 by default) is closed, and at `MCP_SERVICE_HTTP_MAX_SESSIONS` (500 by default) the least recently used session is closed to admit a new one. A closed session answers 404, and the client starts a new session as it does after a restart.
- The HTTP server refuses to start on a legacy `RBAC_SECRET_KEY` or `RBAC_JWT_SECRET` and reports a short or legacy value of its other secrets. `MCP_SECRET_STRENGTH=report` starts it anyway; see `tools/deployer/README.md`.

## Internal rbac.subject Token Exchange

`apps.api` exchanges a server-signed `rbac.subject` authentication JWT inside
the MCP process so the resulting MCP bearer maps back to the same `rbac.subject`
identity in the existing access-token store:

```text
POST /internal/rbac-subject-token-exchange
X-MCP-Internal-Token-Exchange-Secret: <MCP_SERVICE_INTERNAL_TOKEN_EXCHANGE_SECRET>
Content-Type: application/json

{"subject_token":"<rbac.subject authentication JWT>"}
```

The endpoint verifies `subject_token` with `RBAC_JWT_SECRET` and derives the
`rbac.subject` only from `subject.id` in the verified payload. At exchange and on
each MCP bearer request, the server calls RBAC's `authentication/me` with the
original access JWT to check that the session still belongs to this subject.
API calls made by tools use that same access JWT. Requests containing a separate `subject`, `subjectId`, `subject_id`, `rbacSubjectId`, or
`rbac_subject_id` are rejected.

A successful exchange returns an access-only bearer with:

- client id `internal-rbac-subject`;
- scope `mcp:content`, with every operation checked by API RBAC;
- a lifetime capped by `RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS` and the remaining lifetime of the supplied subject JWT;
- no refresh token.

Configure the same dedicated `MCP_SERVICE_INTERNAL_TOKEN_EXCHANGE_SECRET` in `apps.api`
and `apps.mcp`. Do not reuse `RBAC_SECRET_KEY`, do not send
`X-RBAC-SECRET-KEY`, and do not expose this internal endpoint to browser clients.
External authorization-code, PKCE, refresh-token, revoke, and connector flows
remain unchanged. Configure `MCP_SERVICE_URL` in `apps.api` with the Streamable
HTTP resource URL (`http://127.0.0.1:3001/mcp` locally or
`http://mcp:3001/mcp` on the default deployment network).

`MCP_SERVICE_HTTP_HOST` and `MCP_SERVICE_HTTP_PORT` are bind settings for the
MCP process itself; `0.0.0.0` is valid there but is not a client destination.
`MCP_SERVICE_PUBLIC_BASE_URL` and `MCP_SERVICE_PUBLIC_URL` describe the external
HTTPS/OAuth address. Keep `MCP_SERVICE_URL` separate so `apps.api` can use the
correct internal service-to-service address in every environment.

## Public discovery

The MCP HTTP service serves its card at `/.well-known/mcp/server-card.json`.
Clients can use `GET` or `HEAD` without credentials. The card reports the
configured public `/mcp` endpoint, server identity, and which of the tools,
resources and prompts capabilities the server registers. MCP clients
authenticate at `/mcp`.

Local discovery is available at
`http://127.0.0.1:3001/.well-known/mcp/server-card.json` with the default
configuration. On a deployment, set `HOST_PUBLIC_MCP_URL` in the deployer
environment to the public `https://<MCP_SERVICE_SUBDOMAIN>.<DOMAIN>/mcp`
endpoint to enable both the MCP card and the Host catalog. GitHub Actions uses
`HOST_PUBLIC_MCP_URL` for production and `PREVIEW_HOST_PUBLIC_MCP_URL` for previews.

The card and MCP initialization use the name and version from
`apps/mcp/package.json`. OAuth protected resource metadata uses the same name.
Override either value with `MCP_SERVER_NAME` or `MCP_SERVER_VERSION` in the MCP
environment or deployer configuration.

## Deployment

Configure `tools/deployer/.env`:

```env
MCP_SERVICE_NAME=mcp
MCP_SERVICE_SUBDOMAIN=mcp
MCP_SERVICE_DOCKER_HUB_REPOSITORY_NAME=
MCP_SERVER_NAME=
MCP_SERVER_VERSION=
MCP_SERVICE_ALLOW_RBAC_SECRET_FALLBACK=false
MCP_SERVICE_ALLOWED_ORIGINS=
MCP_SERVICE_INTERNAL_TOKEN_EXCHANGE_SECRET=
MCP_SERVICE_URL=http://mcp:3001/mcp
MCP_SERVICE_OAUTH_JWT_SECRET=
MCP_SERVICE_OAUTH_AUTH_CODE_TTL_SECONDS=300
RBAC_JWT_TOKEN_LIFETIME_IN_SECONDS=3600
RBAC_JWT_REFRESH_TOKEN_LIFETIME_IN_SECONDS=86400
MCP_SERVICE_HTTP_MAX_BODY_BYTES=4194304
MCP_SERVICE_HTTP_SESSION_IDLE_TTL_SECONDS=86400
MCP_SERVICE_HTTP_MAX_SESSIONS=500
```

`MCP_SERVICE_DOCKER_HUB_REPOSITORY_NAME` falls back to `API_SERVICE_DOCKER_HUB_REPOSITORY_NAME` when empty. Leave `MCP_SERVICE_ALLOWED_ORIGINS` empty to allow every Origin; OAuth/Bearer still protects data access. Redis stores OAuth clients, codes, access-token mappings, and refresh tokens.
Completed client registrations have no TTL; codes and user tokens expire.
Set `MCP_SERVICE_OAUTH_STORE=redis` or `KV_PROVIDER=redis` for persistent
connections. The in-memory store is for testing and loses all state on restart.
Use `REDIS_MAXMEMORY_POLICY=volatile-lru` so cache pressure cannot evict completed
registrations or the pending-registration index. The local and production Redis
Compose defaults use this policy. Existing `.env` files and explicit overrides
must be updated before rollout; recreating only MCP does not update Redis.
Keep the Redis `/data` volume across deployments. The default RDB snapshots
preserve registrations through a graceful Redis restart; abrupt host failure can
lose changes since the latest snapshot. AOF with `appendfsync everysec` reduces
that window; follow [Redis's live conversion procedure](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/#how-i-can-switch-to-aof-if-im-currently-using-dumprdb-snapshots)
before enabling it on an existing database. Do not clear OAuth keys as cache.
Under memory pressure, expiring tokens can still be evicted and require sign-in;
monitor memory and leave capacity for persistent registrations. See the
[Redis administration instructions](../../tools/deployer/README.md#postgresql-and-redis-administration).

The rendered MCP environment never contains `RBAC_SECRET_KEY`. To use `MCP_SERVICE_ALLOW_RBAC_SECRET_FALLBACK=true` on a server for private debugging, add `RBAC_SECRET_KEY` to the MCP service env by hand; without it the fallback refuses every header.

Deploy or remove only the MCP service:

```bash
cd tools/deployer
./mcp.sh up
./mcp.sh down
```

The full deployer runs MCP after `api` and before `telegram`/`host`.

## Runtime authentication check

`tools/dev/mcp-auth.test.ts` starts an actual MCP HTTP process and loopback RBAC
fixture with signed test JWTs. Supply a dedicated Redis instance; the test
creates both expiring and persistent `mcp:oauth:*` keys. Remove the isolated test
instance afterward. The check exercises SDK login and refresh, expired access
and refresh rejection, single-use exchanges, repeated sign-in after MCP restart,
loopback port changes, hosted ChatGPT/Claude callback URLs, tool discovery and
read calls, the concurrent registration limit, and redirects 301, 302, 303, 307
and 308. It does not use a real user's account or test the API's RBAC
implementation.

```bash
MCP_TEST_REDIS_PORT=<isolated-redis-port> bun test --no-env-file --timeout 30000 tools/dev/mcp-auth.test.ts
```

## Remote client compatibility

Remote clients use Streamable HTTP at the public HTTPS `/mcp` URL, discover OAuth
metadata, register through DCR, and sign in with PKCE S256. No operator key belongs
in a public client configuration. The server currently negotiates MCP protocol
`2025-06-18`; a client must allow that supported version. OAuth Client ID Metadata
Documents (CIMD) and legacy HTTP+SSE are not advertised. Clients that require those
features without a fallback need separate support.

| Client                                            | Connection path and limits                                                                                                                                                                                                                                                                  |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ChatGPT custom connector / plugin                 | Public HTTPS and OAuth. DCR is supported; keep the registered client id for reconnects. [Authentication contract](https://developers.openai.com/plugins/build/auth).                                                                                                                        |
| Claude web / Desktop connector                    | Public HTTPS, OAuth and `https://claude.ai/api/mcp/auth_callback`. [Connector authentication](https://claude.com/docs/connectors/building/authentication).                                                                                                                                  |
| Claude Code                                       | Remote HTTP with OAuth and an HTTP loopback callback whose port may change. [MCP setup](https://code.claude.com/docs/en/mcp).                                                                                                                                                               |
| Kimi Code                                         | HTTP server configuration and `/mcp-config login <name>`. This does not establish custom-connector support in the Kimi consumer chat. [Kimi Code MCP](https://moonshotai.github.io/kimi-code/en/customization/mcp.html).                                                                    |
| DeepSeek and other models in an MCP-capable agent | The agent handles MCP and OAuth. DeepSeek's Responses API currently ignores the built-in `mcp` tool; configure an agent adapter such as OpenCode instead. [DeepSeek tool types](https://api-docs.deepseek.com/guides/responses_api/), [OpenCode MCP](https://opencode.ai/docs/mcp-servers). |

All 29 tools declare `readOnlyHint`, `destructiveHint` and `openWorldHint`.
Reads and previews have no mutation or external-effect flags. The ten generic
mutation tools apply across modules. They can overwrite, delete, restore or
permanently remove records, publish content, create notification deliveries
or fetch a file from a supplied URL. The flags describe those capabilities
even for a dry run. The API still checks permissions on every call.
[OpenAI annotation requirements](https://developers.openai.com/plugins/plugin-guidelines#correct-annotation).

The automated runtime check covers these protocol contracts with the official
MCP SDK and a test RBAC fixture. Hosted account connections, provider-specific
approval screens, subscription restrictions and full API authorization must also
be tested on the deployed endpoint. The model vendor alone does not establish
MCP support in a particular chat application.

### Seller catalogue operations

`ecommerce-offer-create` requires `data.storeId`. It passes that ID in the Subject seller API path and selects the existing Product path when `data.productId` is present. It creates an offer
for an existing Product or atomically creates a Product, owner grant, first
offer, prices and stock. `ecommerce-catalogue-attribute-set` writes an owned
Store rate, Product formula or offer price/stock and checks outstanding stock
reservations. Both tools default to `dryRun: true`; applying a change requires
`dryRun: false` and the signed-in Subject's access JWT. The supplied `subjectId`
must match that caller. A trusted operator key alone does not choose an owner
for these Subject operations.
