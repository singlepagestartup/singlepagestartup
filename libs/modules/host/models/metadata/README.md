# Host Metadata Model

Metadata stores editable SEO fields in the database. Pages select it through
`pages-to-metadata`. Template covers use `metadata-to-file-storage-module-files`.
For a page-specific cover, open [Page → Relations → Files](../page/README.md#editing-page-seo).

Page owns URL lookup and SEO assembly. Metadata stores the editable values and
file associations consumed through the Page–Metadata relation. See
[Page SEO operations](../page/README.md#seo-operations).

## Masks

Use the URL constructor's collection names inside square brackets:

```text
[blog.articles.title] — Example
[ecommerce.products.shortDescription]
[social.profiles.title]
[host.pages.metadata.seo.keywords]
[blog.articles>blog.articles-to-file-storage-module-files>file-storage.files.file]
```

Roots must resolve from an exact field value in the current route. Related values
require an explicit supported relation chain, with at most four hops. There is
no unfiltered global model lookup. Fields must be present in the anonymous API
response; inherited properties and prototype paths are rejected. Localized values
use only the requested language. Rich text becomes plain text. A missing
model value or related record leaves its token empty. Other tokens and
literal text in the same field remain visible. Invalid syntax and ambiguous
references produce preview diagnostics. Unresolved masks never reach HTML.
Old `{title}` / `{description}` syntax is unsupported.

The `metadata.seo` and `metadata.seoDisplay` mask paths belong to Host Page.
For Article, Product and Profile pages use the localized model fields in
Metadata masks, such as title, subtitle, shortDescription or description.
Their general JSON metadata remains available for other content data.

Roots resolve from the current Page's URL values, current Page or selected
Metadata. Registered API model contracts supply public fields. Relation keys
come from the registered database foreign keys, rather than an SEO-specific
relation list. Ambiguous associations produce a diagnostic. Related data and
publication state do not define an independent SEO policy.

## Updating article templates

The bundled article pages use `[blog.articles.title]` and
`[blog.articles.subtitle]`. Without a subtitle in the selected language,
the description stays empty.
The subtitle supplies the short description in HTML, Open Graph, Twitter
and, for indexed pages, JSON-LD. The article body stays in `description`.

Before upgrading an installation that remapped Metadata IDs during seed,
compare the templates linked to each Page with the previous dump. Seed
matches by ID first. For remapped rows it compares the creation timestamp
and the saved fields. Changing a mask in the dump alone can therefore add
a new template while the Page still selects an older one.

Back up the matching rows and their Page links. Use the Metadata SDK to
update the three description masks on linked copies that exactly match
the old template apart from IDs and update timestamps. Preserve local
customizations. Preview each route in every published language, check the
selected template and verify that a second seed adds no copies.

## Covers, author and structured data

`opengraphImage` and `twitterImage` are text fields accepting a mask or URL.
A public image linked to the Page with variant `cover` takes precedence for
both Open Graph and X. The resolver orders these links by `orderIndex`, then
by link ID, skipping inaccessible files and non-images. With no usable Page
cover, Open Graph uses the explicit template image, then the first image
linked to the selected Metadata, then the primary Metadata's cover. X uses
its own template image when available and falls back to Open Graph.
File covers include dimensions and alt in Open Graph and Twitter. They use the
page language, the installation's default language, then `und` for text whose
language is unspecified. A saved empty string stays empty. Cover URLs are
absolute and public.
No cover means no image tag. Favicon is never used as a cover.

`author` accepts a real author name or mask. A Profile–Article link does not
establish authorship. HTML may contain an explicit author; JSON-LD omits an
unverified Person/Organization type. The generic WebPage JSON-LD uses the calculated
Page title, description, canonical and cover. The resolver does not infer BlogPosting, Product or authorship
from a model name. Host escapes JSON-LD before serializing it into a script.

Canonical uses the public Host origin and localized pathname, omitting tracking
queries/fragments. Content-changing query parameters require a project-specific
canonical policy. Indexable Pages publish hreflang for the languages configured
in Host. See [Language alternates](../page/README.md#language-alternates).
Page variants govern inclusion in sitemap and robots metadata. Metadata masks
read public API data without carrying the visitor's credentials. Missing text
does not change the Page's publication state.

## Editing and compatibility

Both admin form generations expose the editable fields and file relations.
Host composes a Page `seo-preview` variant into each Metadata form through its
`preview` slot. The form supplies its current Control and Metadata ID; the Page
client reader watches those unsaved values and calls the Page SDK. Metadata
has no dependency on the Page service, SDK or frontend component.

Studio keeps the SEO preview under Host Page. Article, Product and Profile
provide a general JSON metadata editor.

Before upgrading a project with templates that reference entity-level SEO,
update the linked Metadata records through the owning SDK or admin using the
corresponding model fields.

| Former mask                                     | Replacement                             |
| ----------------------------------------------- | --------------------------------------- |
| `[blog.articles.metadata.seo.title]`            | `[blog.articles.title]`                 |
| `[blog.articles.metadata.seo.description]`      | `[blog.articles.subtitle]`              |
| `[ecommerce.products.metadata.seo.title]`       | `[ecommerce.products.title]`            |
| `[ecommerce.products.metadata.seo.description]` | `[ecommerce.products.shortDescription]` |
| `[social.profiles.metadata.seo.title]`          | `[social.profiles.title]`               |
| `[social.profiles.metadata.seo.description]`    | `[social.profiles.description]`         |

Use the corresponding model masks for search, Open Graph and Twitter title
and description. Configure keywords in the Page SEO editor or Metadata
template. Preserve other JSON data such as social image references and
the Page–Metadata links. Old entity-level SEO masks produce preview
diagnostics and the Page's fallback until the template is updated.

All existing text fields remain stored: title, description, keywords, author,
viewport, Open Graph title/description/URL/type/site name/locale and Twitter
card/site/creator/title/description/URL/domain/app-country. Image fields are new.
`default`, `primary` and `hidden` are record variants. Admin variants remain
available for managing these records.

Legacy `viewport` remains in the database but is deprecated; Next.js supplies
one responsive viewport with zoom enabled. Legacy Twitter URL/domain/app-country
and unsupported card/type values do not create head tags. Check existing custom
viewport values before rollout. Author and keywords are omitted when absent.
