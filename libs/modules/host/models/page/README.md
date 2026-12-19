# Host Page Model

Pages own URL masks and compose layouts, widgets and Metadata through explicit
relations. One record serves all configured presentation languages. The database
keeps URL unique. `metadata` is the same JSON container used by other content
models. The language maps in `metadata.seo.title` and `metadata.seo.description`
supply localized text to Metadata masks and the Page resolver.
The old `language` column is retained for compatibility and has no routing,
publication or indexing role.

The seed matches pages by their unique `slug`. Keep the slug when changing a
page URL so the seed updates the same page and preserves its ID. When upgrading,
the migration gives each existing row a stable slug derived from its URL at
migration time. The same URL produces the same initial slug across installations
even when their page IDs differ. New pages receive a generated slug unless the
editor supplies one. Older dumps without a slug can still match a page by URL. If a site already
uses the incoming URL, the seed can adopt its snapshot slug while the row still
has its original migration-generated slug.
A page's layout and widget assignments are managed separately in Host Pages.

## Route lookup

`findByUrl({ url })` tries static pages before dynamic masks. The HTTP handler
accepts a bare or locale-prefixed path and removes a supported locale prefix.
The owning service resolves the resulting path independently of language.
It returns `IResolvedPage`: the saved Page and a computed `routeParams` map.
Keys are complete placeholders such as `blog.articles.slug`; values retain
encoded pathname segments. Field lookups target exactly one entity. Hidden
or draft Pages return 404. Dynamic values are resolved through the registered API
source used by the Page URL constructor. Unknown sources/masks are rejected.
The map is not stored. Queries and fragments are not route parameters.

Host leaf compositions use Page `variant="url-segment-values"` callbacks and
pass explicit IDs/slugs to domain components. Keep the complete map in that
callback. The scalar `url-segment-value` API remains compatible. Client lookup
keys include the requested URL; unresolved pages return undefined, static pages
return an empty map. Missing keys remain undefined.

`default` composes the page; `hidden` renders nothing and is unavailable as a
public route. `find`, `find-by-url`, both URL readers and both admin generations
retain their ordinary roles. The hidden view is selected through the ordinary
variant registry; shared readers do not suppress records by their saved variant.

## Visibility and caching

Publication and indexing use the persisted Page.variant:
default and project presentation variants are indexable, noindex keeps the
Page accessible but excludes it from sitemap, and hidden returns 404.
Legacy draft records also return 404. An indexable Page can additionally
require a public Markdown body for each concrete path and language. Hidden
remains publication state rather than an authorization boundary.

Open **Host → Page → Edit → SEO → Indexing** to require content that a
visitor can read without signing in. The Page metadata JSON displays the same
setting.

```json
{
  "indexing": {
    "requirePublicContent": true
  }
}
```

The condition is useful when one Page mask serves both published and
unavailable content, such as a guest detail renderer that may show an
unavailable-item message. It also works on static Pages. The effective
public Markdown policy must resolve every named route record and render a
nonempty body. A Page can stay accessible in HTML while a concrete address
has no public Markdown and cannot be indexed. The condition uses the owning
Page only, so another URL mask for the same record has its own policy.
Removing this key or setting it to false restores variant-only indexing.

Shared REST reads, counts and ID lookups use the requested filters without
assigning access rules to variant names. Authorization, ownership and output
schemas remain independent of presentation variants. Administrative reads use
the same SDK contracts and the caller's credentials.

The API response cache tracks the actual dependencies of Page operations,
including dynamic URL sources. Host renders the public document on each request
so the API can recheck permissions for nested records. Layouts read the locale
from the `[language]` route parameter. Admin has a separate route.

The `document` Page variant is a server reader for `Page.resolvePageSeo`.
It resolves existence and SEO before rendering saved Page content or a Suspense
boundary. The route supplies only the path and locale. Metadata and document
share one React request cache.
The root loading boundary is omitted so a missing Page returns HTTP 404.
Global errors and unmatched routes have standalone fallback documents.

Eligible anonymous Page/Metadata SDK reads use the Next data cache and
consistency tags. The route sets a default revalidation interval of one hour.
Nested API reads contribute their dependencies to the consistency context.
Committed mutations invalidate those tags asynchronously before notification
delivery, including captured direct database writes. Record detail requests,
Authorization/Cookie reads and draft previews bypass the Next data cache.
The API can serve a cached public record after authorization. Current-Subject
controls remain in client compositions. An API outage can prevent rendering
even a previously visited page.

## Editing Page SEO

Open **Host → Page → Edit → SEO**. **Details** contains the internal page
title, description and route. The editor labels stay in English when you
switch the content language.

1. Choose a language. For a dynamic Page, enter a matching path for an
   existing record, such as `/en/blog/articles/example`. The preview updates
   as you edit. A Page's fields and cover apply to every URL it serves.
   When a template reads an article's title and subtitle, edit that article
   in Blog to change just its own text.
2. Enter the search title, description and keywords. The source below the
   title and description shows where each preview value came from. A
   template can read the localized Page SEO field, supply a literal or read
   another model. To inspect its masks, open **Relations → Metadata** and
   follow the Metadata arrow. The first accessible template wins in ascending
   order of `orderIndex`, then relation ID. A value of `-1` comes before `0`.
3. In **Social sharing**, choose the template, search text or custom text
   independently for each title and description in Open Graph and X.
   Review the robots preview for the selected address and language.
   **Save Changes** saves all edited languages, visibility and Page metadata.
4. Save a new Page before opening **Relations → Files**. Select an existing
   image or upload a new public file. Uploading adds the file to the library
   immediately. Applying the cover saves a
   [Page–File link](../../relations/pages-to-file-storage-module-files/README.md)
   with variant `cover` independently of the text draft. Removing the cover
   preserves the file and restores the template image when available.
   Return to **SEO** to preview the updated cards.
5. The same image supplies Open Graph and X for all languages of the Page.
   Edit its localized alternative text on the File record. To display a
   banner in the page body, configure the corresponding content widget.

The JSON maps `metadata.seo.openGraph` and `metadata.seo.twitter` hold
`title` and `description` by language. Omitting a language retains the
template, `null` inherits the search value and a nonempty string overrides it.
An empty string uses the template fallback. The Page stores no image URL
or file ID in its JSON.

## SEO operations

The Page server SDK owns these operations.

`api.generatePageSeo({ url, language?, page?, metadataDraft? })` returns Next.js
`metadata`, `structuredData` and mask `diagnostics`. Host uses
`api.resolvePageSeo(url)` to share the resolved Page and SEO within one
server render. Public reads use the shared finite Next cache and dependency invalidation.
Pass `options: { cache: "no-store" }` for an uncached read; metadata drafts always
bypass caching. `api.generate` is the compatibility adapter returning
only Next.js metadata. Neither operation writes generated text to the database.

The first accessible linked Metadata wins. Fields from other linked records
are ignored. The title and description each use the first available value
from the linked template, the localized Page SEO field, the corresponding
Page detail, the primary Metadata and the environment. The masks
`[host.pages.metadata.seo.title]` and `[host.pages.metadata.seo.description]`
explicitly read the current language's Page SEO fields. A valid mask such as
`[blog.articles.title]` keeps precedence over the Page fields. Pagination
adds a page number. Hidden and draft Pages return 404.

For Pages with the public content requirement, SEO uses the same eligibility
check as Sitemap and IndexNow. An ineligible localized URL emits noindex,
has no language alternates, and omits WebPage structured data. Source failures
propagate; invalid/missing mask values use fallback and produce preview
diagnostics.

Public rendering uses `GET /api/host/pages/seo?url=...` on apps/api.
A supported prefix such as `/en/about` selects the rendering language; `/about`
uses `internationalization.defaultLanguage.code`. No language query parameter
is sent. The Page service selects the Page, reads
PagesToMetadata, and resolves the selected Metadata through its public SDK.
It uses the same configured RoutingService as URL lookup for mask context.
Metadata retains its ordinary CRUD service and file relations.

`POST /api/host/pages/seo-preview` accepts a concrete URL and unsaved
Metadata values. The Page service checks publication and resolves the draft
without saving. Preview returns no-store/noindex, accepts accessible noindex
Pages and rejects hidden/draft or missing Pages. The middleware excludes this
read-only POST from mutation invalidation.

The authenticated administrator endpoint `POST /api/host/pages/seo-preview/page`
accepts a concrete `url` and a Page draft with its saved `id`, title,
description, variant and metadata. The URL must belong to that Page. The
private, uncached response includes the selected template, text sources and
cover source. Public SEO and Metadata previews omit those source details.

The Page client SDK exposes `previewSeo`; the Page server SDK exposes
`resolveSeo`, `previewSeo` and the Next adapters above. Next adapters restore
metadataBase as a URL and map HTTP 404 to notFound. Public reads contribute
their actual consistency dependencies to the aggregate API cache and Next tags.
Host has no separate SEO API route.

### Language alternates

An indexable Page emits the same set of `hreflang` links from every eligible
locale in `internationalization.languages`. The URLs differ only in their
locale segment, preserving the concrete pathname, encoded values and page
number. The current locale's link equals its canonical URL. An installation
with one eligible language emits one self-reference.

By default, the configured languages apply even when Page Metadata or
translated content is missing. For Pages with the public content requirement,
each language must render a public body. Host uses the resolved URL and
indexing policy to build the links. Previews and accessible `noindex` Pages
keep only the canonical link.

## Sitemap and robots

Anonymous `GET /api/host/pages/urls` lists concrete, language-neutral available
Page URLs. Each entry contains `url`, `pageId` and the owning Page's `variant`.
It includes accessible noindex Pages and excludes hidden/draft Pages. The most
specific matching Page owns the URL; broader masks cannot restore a hidden URL
or replace the noindex policy of a more specific Page.

An indexable Page with `metadata.indexing.requirePublicContent` enabled adds
a `languages` array to each concrete entry. The array contains only locales
that render a guest Markdown body. An empty array keeps the Page's ownership
of the URL while excluding it from Sitemap and IndexNow. The Page service uses
the selected Page's guest body policy with bounded concurrent checks. When
a public source fails and the service cannot establish whether a body exists,
enumeration fails instead of treating the whole affected route as unpublished.

When public read caching is enabled, Host Page can reuse a positive guest
publication check for the same Page fields, URL, language, route IDs and
read limits. Each hit validates the recorded data and permission versions
through Consistency. An incomplete dependency snapshot, partial render or
failed read cannot populate this cache. The cache holds up to 512 checks
per service instance for up to five minutes. Each sitemap request still
enumerates current Page routes. Concurrent requests share a pending build.

Page URL masks expand registered API fields and pagination. Sources come from
the module registry used to mount apps/api. Public collections supply candidates;
when a collection is protected, RBAC's `publicResourceIds` SDK operation supplies
IDs with exact public GET Permissions. Host reads these records anonymously by
ID and omits missing or denied records. ID-based masks also check detail access
when their collection is public. Non-ID lookups on protected collections resolve
against these same exact public records. Host does not interpret Role bindings,
use operator credentials or maintain model allowlists. Temporary source failures
propagate instead of returning a partial successful list. The enumeration safety
cap is one million candidates, independently of XML file limits.

The server SDK preserves `pageId`, `variant` and `languages` while retaining its existing
segment-array `url` representation. Sitemap filters indexing policy separately
with `sitemapUrls`; it excludes noindex entries and respects an explicit list
of verified languages.

Host `/sitemap.xml` uses the standard sitemap namespace, absolute public URLs,
configured languages and deterministic deduplication. Each candidate expands to
its eligible configured URL prefixes without creating more Page records. It emits a urlset or
an index of `/sitemap.xml?part=N` chunks, each within 50,000 URLs and 50 MiB.
Invalid chunk numbers return 404. API failure returns no-store HTTP 503 with
Retry-After; a successful empty collection is a valid empty sitemap. Language
alternates appear in HTML metadata. The sitemap omits modification dates and
alternate-link elements.

Pagination sizes must be positive safe integers. Page 1 uses the unnumbered
URL; subsequent pages keep separate canonical URLs. Locale redirects use 308.
Robots publishes the absolute sitemap URL and allows crawling so a crawler can
read each Page's noindex response. It has no application URL exclusions or
universal query-parameter cleanup policy. Host serializes the candidates supplied
by Page API without applying another URL-prefix filter.

## IndexNow notifications

The Admin V2 settings screen calls the Page client SDK. The Page controller
requires an active administrator for each `POST /api/host/pages/indexing`.
The Startup service inherits the Singlepage operations below.

- `check` compares the configured Google and Yandex TXT and Bing CNAME
  challenges with public answers from Google Public DNS. It checks the
  configured Host key file independently. The API does not receive Cloudflare
  credentials and cannot establish who owns a webmaster account.
- `pages` accepts `query` and `offset` and returns at most 50 matches. It
  derives localized canonical addresses from the same routes as the sitemap
  and excludes non-document paths.
- `submit` accepts up to ten selected URLs. The service requires an HTTPS
  production origin, verifies the live key again and recomputes eligible
  addresses. It reads each selected document without cookies or redirects.
  It skips failures, responses over 4 MiB, pages marked noindex and pages
  without a single matching canonical. A single POST to IndexNow contains
  the remaining addresses. The result separates skipped URLs from attempted
  submissions and carries the provider status when available.
- `scan` starts a background comparison without contacting IndexNow.
  Read `check.scan` for progress, the last result and up to 50 pending URLs.
  An administrator can select and submit URLs before the next scheduled run.
  A busy result means another scan or submission owns the site lease.

### Nightly IndexNow comparison

The Agent job `host-module-page-indexnow` runs at 01:00 UTC on the production
API (04:00 in Moscow). The scheduler uses the API process time zone. Adjust
the cron expression on installations using a different time zone. The
scheduled handler checks the Moscow date and time, including on first
registration. It needs a production HTTPS origin, a verified key and the
matching Host release. Saving a record or importing data with seed never
submits URLs. See the [deployment guide](../../../../../tools/deployer/README.md#indexnow-in-host-settings)
for key setup and rotation.

The first scan establishes a baseline without notifying search engines.
Each comparison enumerates localized URLs using the Sitemap rules. The
fingerprint covers the guest document's ordered blocks and the effective
SEO title, description, keywords, authors, Open Graph and X fields, including
image metadata. It excludes shared navigation, the footer,
agent instructions and generation timestamps. A guest price or link
change can affect several pages. An incomplete read preserves the previous
fingerprint. A route removed from the inventory receives no automatic
deletion notification.

The internal PostgreSQL tables `PageIndexingDocument` and `PageIndexingScan`
store fingerprints and current scan state per origin, outside dump and seed.
The public Markdown endpoint still renders on demand. A site lease prevents
concurrent submissions. New and changed pages must pass the same live
document checks as a manual submission. A 200 or 202 response records the
accepted fingerprint. IndexNow can still be verifying the key after a 202.
A failed attempt leaves the change pending for a later scan. Acceptance
does not guarantee indexing.

## Public document content

`GET /api/host/pages/content?url=…` reads the saved Page and walks the content
placements registered by its mounted modules. Each named URL parameter must
resolve to one current, guest-readable record reachable through a body placement.
For a protected slug collection, the mounted resource repository looks up IDs
matching the slug and the anonymous exact GET Permission scope. It limits
the result to the remaining guest read budget. The Markdown policy reads
each candidate anonymously by ID and confirms the slug and public variant.
Sitemap and SEO reuse the route IDs they have already resolved for these checks.
If the remaining budget cannot cover the matching candidates, the request fails.
Hidden, draft, private, noindex and unregistered variants are omitted. A public
body can include separate layout content in the Markdown response. Search
uses the body alone.

The document response stays `no-store`. With HTTP caching enabled, Page can
reuse a guest SDK page or an exact record within the API process. Each hit
checks the Consistency versions for that read, including its permissions.
Concurrent callers wait for a matching read and validate the saved result
independently. A failed or denied read, a page with missing details, or an
incomplete dependency snapshot cannot populate the cache. Pagination still
counts denied IDs toward the source offset and the document's row limit.
The traversal uses the effective `find` method, including Startup overrides.
A custom reader that omits the SDK's `onCollectionRead` callback runs on
every document request because its source page size is unknown.

The Page content service's `createReadCacheOptions()` sets a five-minute
lifetime and limits the cache to 512 entries of at most 64 KiB of JSON each.
Lower `PUBLIC_READ_CACHE_MAX_SIZE` and `HTTP_CACHE_MAX_ENTRY_BYTES` values
take precedence. Setting `PUBLIC_READ_CACHE_TTL_MS` to zero disables reuse.
Startup can override these settings without changing the traversal limits.

Every model and relation exports its Singlepage `content` registry from
`frontend/markdown/src/lib/singlepage/variants.ts`. The registry imports
each variant's policy and block renderer. A model policy declares visible
fields and optional card or link views. A relation policy declares a
placement's parent, target and applicable parent variants or views. A
relation can declare node policies when its rows are child targets. Use the
owning server SDK and the traversal's bounded guest context for data reads.

Every entity also exports `content` from its generated
`frontend/markdown/src/lib/startup/variants.ts`, with `variants: {}` by
default. The package entrypoint always combines both files. Edit the
Startup map to replace a variant, relation node, or renderer. Set a policy key to `false`
to disable it, or remove that key to restore the inherited entry. To reset
all overrides, restore `content` to `{ variants: {} }`. These edits require
no regeneration.

The module, model and relation generators refresh manifests when adding or
removing entities. To reconcile entrypoints and manifests for an existing
tree, run the following command. The generator preserves both variant files.

```sh
NX_PREFER_NODE_STRIP_TYPES=false npx nx generate @sps/sps-generator-plugin:content-registries
```

New models and relations contribute no records by default. Generate with
`--publicMarkdown` to opt in and check the emitted policy against the
guest UI. Host composes entity entrypoints for mounted modules. Custom API
compositions can supply additional manifests to `mountApiModules`. See the
[Markdown variant contract](../../../../../.agents/contracts/engineering/frontend-components.md#public-markdown-variants).

## Public site search

Host serves Markdown at `/.well-known/search` for GET, HEAD and QUERY.
WebMCP's `search_site` uses that endpoint. The Page server SDK sends the
query to `GET /api/host/pages/content?q=…`. Supply `q` for search or `url`
for a single document. Both reads use the public content policy and return
no-store and noindex headers.

The Page repository migration adds a PostgreSQL index of body, heading and
pathname terms per localized document. The API starts its worker after mounting
Host and opening the listener. It resumes a bounded scan from a database
checkpoint, and only one replica holds the current scan lease. The
index survives API and Host restarts. Apply the Page migrations before
starting the updated API, then deploy Host.

Search can report partial coverage while the first scan runs or a source is
temporarily unavailable. The worker discovers concrete paths from Page masks
with registered ID or slug bindings. A content registry can provide a bounded
ID-ordered guest reader for a route source that uses a public projection, as
the Social author directory does. The worker verifies every document through
the anonymous content SDK. Before returning a hit, search retrieves that
document again to confirm it is public and derive the title and snippet from
current body content. Search indexes the entire bounded public body and
discards words that exceed its query or UTF-8 byte limit. The Host converts localized paths to absolute links
using its configured public origin.

## Migrating language-specific copies

For an installation with the earlier URL/language duplicates, apply the additive
JSON migration first, consolidate data, then restore URL uniqueness. Keep CMS
writers stopped during this maintenance window. See
[Page consolidation](../../../../../tools/runtime/README.md#page-language-consolidation).
The tool retains original Page IDs and before-images, checks equivalent Widget/
Layout associations, preserves translated literal SEO copy in Page JSON, and
keeps dynamic Metadata masks. Conflicting compositions stop preparation.
Legacy Metadata/File records remain available; seed snapshots are not rewritten.

## Route source composition

Host receives serializable resource descriptions through each connected
module's describeRoutes contract. Entity apps delegate to their controllers,
services and repositories; only the owning repository inspects its table.
Host receives the mounted modules through its `configureRouting` hook. Page
reads the column names and foreign-key references for those modules when it
resolves its first route in that assembly.
New module app overrides and generator output must preserve describeRoutes.
