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

Choose **Host → Page → Edit → SEO → Indexing → Page visibility**.

| Option                  | Page variant | Public response   | Sitemap and IndexNow candidates |
| ----------------------- | ------------ | ----------------- | ------------------------------- |
| Public · allow indexing | `default`    | `index, follow`   | Included                        |
| Public · noindex        | `noindex`    | `noindex, follow` | Excluded                        |
| Hidden · 404            | `hidden`     | HTTP 404          | Excluded                        |
| Redirect · 301          | `redirect`   | HTTP 301          | Excluded                        |
| Redirect · 308          | `redirect`   | HTTP 308          | Excluded                        |

The choice applies to every language and address served by the Page. Legacy
`draft` Pages return 404. Project presentation variants retain their saved
value until an editor explicitly chooses a visibility option. Use RBAC to
protect private data. A public noindex Page remains accessible to visitors.

To move an existing page, keep its old path in **Details → Url**. Choose
**Redirect · 301** or **Redirect · 308** and enter a local path in **Redirect to**.
For example, moving `/news` to `/blog` sends `/ru/news` to `/ru/blog` and
`/en/news` to `/en/blog`. To force one language, enter `/en/blog`. Incoming
query parameters survive unless the destination sets its own value for the
same key. A fragment in the destination is included in the redirect.

The Page stores the numeric status in `metadata.indexing.redirectStatus` and
the path in `metadata.indexing.redirectTo`. Changing visibility keeps both
values. Only the `redirect` variant activates them. Use a concrete Page URL
such as `/news`, without a wildcard, encoded alias or trailing slash. The
editor and API reject external destinations and self-redirects. The API also
checks for indirect cycles. Check that the destination serves the intended
content before enabling a redirect.

For public document GET and HEAD requests, the Host proxy calls
`Page.redirectByUrl` before choosing HTML or Markdown. The API uses the
unique URL index to check for a redirect and verifies the chain on a match.
When Host revalidation is configured, each Host process remembers a public
redirect or its absence for up to `PUBLIC_READ_CACHE_TTL_MS` (30 seconds by
default). Only successful guest responses with a registered Consistency tag
qualify. Tag or path revalidation removes the matching entry. Layout
revalidation clears the redirect cache. Each request still constructs its
own localized destination and query string.
The lookup has a 1.5-second timeout. If it fails, regular routing continues.
The old URL can then return 404 until the lookup recovers.

Sitemap and SEO no longer render Markdown to decide whether to list a URL.
Older installations may still have `metadata.indexing.requirePublicContent`.
Host ignores that key and the Page editor removes it on save, preserving
other metadata. IndexNow still reads guest Markdown when comparing pages.

Shared REST reads, counts and ID lookups use the requested filters without
assigning access rules to variant names. Authorization, ownership and output
schemas remain independent of presentation variants. Administrative reads use
the same SDK contracts and the caller's credentials.

The API response cache tracks the actual dependencies of Page operations,
including dynamic URL sources. Host renders eligible guest documents on
first use and revalidates them after 86,400 seconds or an earlier dependency
change. Layouts read the locale
from the `[language]` route parameter. Admin has a separate route.

The `document` Page variant is a server reader for `Page.resolvePageSeo`.
It resolves existence and SEO before rendering saved Page content or a Suspense
boundary. The route supplies only the path and locale. Metadata and document
share one React request cache.
The root loading boundary is omitted so a missing Page returns HTTP 404.
Global errors and unmatched routes have standalone fallback documents.

Eligible anonymous Page/Metadata SDK reads use the Next data cache and
consistency tags.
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

1. Choose **Content language** under **Search preview**. For a dynamic Page, enter a matching path for an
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
   In **Indexing**, choose the Page visibility.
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
`[blog.articles.title]` keeps precedence over the Page fields. Article title and
subtitle masks prefer the article’s search title and description in the
requested language. When a translation has no heading, the reader displays
the English article. Its English search fields then supply missing values.
A translated article with an empty subtitle keeps its description empty
unless the author supplied a search description in that language.
Other missing localized fields or absent linked records contribute an empty string. A description consisting only of that token stays empty in
search and social metadata. Pagination adds a page number. Hidden and draft
Pages return 404.

Page SEO metadata is available on Host Page. File Storage File separately owns
localized media titles and alternative text. Dynamic Metadata templates read
ordinary localized fields of Blog Article, Ecommerce Product and Social
Profile. The mask resolver rejects SEO metadata paths from other models.

An accessible noindex Page or a noindex route record emits noindex, omits
language alternates and has no WebPage structured data. Source failures
propagate. Invalid syntax and ambiguous references produce preview diagnostics.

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

The configured languages apply even when Page Metadata or translated
content is missing. Previews and accessible `noindex` Pages keep only the
canonical link.

## Sitemap and robots

Anonymous `GET /api/host/pages/urls` lists concrete, language-neutral available
Page URLs. Each entry contains `url`, `pageId` and the owning Page's `variant`.
It includes accessible noindex Pages and excludes hidden, draft and redirect Pages. The most
specific matching Page owns the URL; broader masks cannot restore a hidden URL
or replace the noindex policy of a more specific Page.

Sitemap requests `GET /api/host/pages/urls?indexableOnly=true`. IndexNow uses
the same Page service option. This skips expansion of non-indexable masks
while preserving their priority over broader routes. The Agent's HTML warmup
still uses the full list, including accessible noindex Pages.

A URL segment must identify one visible record. Ambiguous values are
excluded from the list. Missing Markdown does not hide an otherwise public
address.

A Product slug under a Page with the visible RBAC service detail Widget
must match a default service with an open standalone offer at the primary
Store. The route reader checks the saved Widget placements and guest
catalog once per template when building the URL list. A mismatched service
URL gets noindex and stays out of Sitemap. The same product can still be
indexed under an ordinary Product Page.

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

The Admin V2 settings screen calls four Page SDK operations. Each endpoint
requires its own HTTP Permission and an active administrator. The routes use
POST with strict JSON bodies and a 32 KiB limit. Responses are private and
uncached.

| Route under `/api/host/pages/indexing` | Page SDK           | Body                            |
| -------------------------------------- | ------------------ | ------------------------------- |
| `/check`                               | `indexingCheck`    | `{}`                            |
| `/scan`                                | `indexingScan`     | `{}`                            |
| `/pages`                               | `indexingPageFind` | `{query, offset}` from `params` |
| `/submit`                              | `indexingSubmit`   | `{urls}` from `data`            |

When upgrading a Startup override, move each former action to its own
`indexing/<action>` handler and service. Replace the former shared POST
Permission with one grant per allowed operation. Scheduled scans continue
to call the indexing service directly.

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
