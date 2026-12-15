# Website Builder Widget Model

## Purpose

Widgets store reusable content blocks (text, media, structured sections) for building UI sections.

## Fields

- `title`: widget title (localized plain text).
- `subtitle`: widget subtitle (localized TipTap content or existing plain text).
- `description`: widget description/content (localized, rich text).
- `anchor`: HTML anchor for in-page navigation.
- `className`: custom CSS classes.
- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant/style.
- `adminTitle`: title shown in admin interface.
- `slug`: URL-friendly unique identifier.

## Protected text

`content-protected-rich` stores a localized title and rich text for a protected
placement. Its renderer consumes authorized props. The Widget repository uses
the saved variant to exclude protected Widgets from ordinary reads, counts,
writes and dumps. Standard seeds skip snapshots with this variant. Create and
edit the block through its owning editor. The Widget stays protected after a
placement is removed or its Article is deleted.

In Admin V2, open **Website Builder → Widget → Protected** to find a block by
title or UUID. The editor shows its Article IDs and lets administrators
update the title and rich text, including for blocks without a placement.
The Host supplies the [Subject editor](../../../rbac/models/subject/README.md#protected-widget-administration)
through a slot. Collections retain their public scope. On a direct GET by ID,
the API delegates protected records to Subject for a fresh access check.

### Nested publication materials

An author can add one composition to a protected section in **My publications**.
The [Widget repository](backend/app/api/src/lib/repository/publication-material.ts)
owns the ordered Slider and Slides, Features, ButtonsArrays and Buttons, or
Logotype. A single media block links the Widget directly to a private file.
Cards and slides can include their own buttons. Each placement uses a dedicated
set of child rows. Replacing a composition locks the Widget and updates the
children in the same transaction. Removing its placement leaves the protected
Widget intact.

Child records and their links use the reserved `publication-private` variant.
Generic repositories exclude these records and links to protected endpoints
from collection, detail, count, write and dump operations. After Subject
authorizes the Widget, its existing detail response includes a bounded
`material` field. The reader renders that field directly. It never needs a
recursive API or a public fetch of the nested records. The public page builder
continues to use ordinary variants and their existing readers.

File references must belong to this publication. File metadata and streaming
are authorized independently. A file removed from a block remains an attachment
at the end of the article. Removing or replacing a block does not delete bytes.

When updating a deployment, upgrade all API readers before enabling material
writes. Earlier releases cannot filter the reserved rows. Before rolling back,
restore a compatible backup or isolate the new records and links from public
readers, then clear shared caches.

## Variants

- `content-ai-chat-materials-processing`: expandable materials-processing disclosure.
- `content-help-default`: support-page heading, support card with its own title and icon, form slot and response information. The Widget receives its persisted data through the owning RBAC Widget relation and renders the Subject/CRM form supplied as children.
- `content-authentication-default`: the saved heading, imagery and aside around the selected authentication form. Separate page records can share this variant.
- `footer-ai-chat`: server footer presentation with locale-aware destinations.

- `default`: sample component, for debugging.
- `content-default`: saved hero copy, ordered media, sliders, features and CTA groups.
- `content-showcase`: saved introduction with ordered `selectable` Features. Native radio inputs select one associated scrollable screenshot; each instance has its own selection group.
- `content-cta`: saved centered call to action with linked button groups.
- `content-rich`: article section with saved rich text, ordered Features and actions.
- `content-hero`: saved localized hero heading, subtitle and description with ordered media and CTA groups.
- `content-page-header`: a compact full-width page introduction with saved subtitle as eyebrow, title as h1, rich description and exact ordered action groups. The default semantic classes set its compact spacing; saved `className` and explicit view classes can adjust the presentation. Its child slot renders separately, with no media column or Feature association payload.
- `content-feature-split`: a two-column h2 section. Saved subtitle, title and rich description supply its copy; exact media, Feature and action associations supply its content. Without linked media, the heading and body occupy separate columns.
- `content-feature-split-reverse`: the same section with a left illustration using `object-contain`.
- `content-definition-grid`: an h2 capability collection with ordered saved Features and action groups. The Widget's `className` controls its grid.
- `content-definition-grid-page`: an h1 page-level collection using the same saved fields and associations.
- `content-steps`: a numbered process. Each ordered `step` Feature starts a column; subsequent document Features belong to that step until the next step. A `copy-request` Feature opens in a disclosure below the process. The Widget reads exact linked Feature records for grouping and renders each through the default relation, forwarding nested content as a JSX slot. Column placement does not depend on the number of documents.
- `content-offer`: a dark h2 panel with saved subtitle, title, description, Feature content and actions.
- `content-offer-card`: a light offer panel over the same persisted fields.
- `content-faq`: saved introduction and actions on the left, ordered `dropdown` Features on the right. The generic questions heading is localized for English and Russian.
- `content-feature-find-card`: saved section heading and description with ordered Feature cards and CTA groups.
- `content-form`: saved heading and description around a rendered domain form slot.
- `content-collection`: saved h2 heading, subtitle, description, exact action groups and ordered linked Sliders around rendered collection rows and an optional footer slot. The saved `className` controls the content grid; a detail frame may leave its heading empty when the model supplies one.
- `content-feature-find-row`: two-column saved contact introduction and features with a rendered form slot. The owning domain Widget supplies its form as children or contactForm.
- `footer-default`: saved brand description, Logotype, ordered navigation groups and copyright. A `footer-column` ButtonsArray supplies each group's heading; other arrays retain their existing presentations.
- `navbar-default`: site header/navigation bar (menus, branding).
- `find`: internal data-fetch wrapper for queries; not used directly on pages.
- `admin-select-input`: admin UI select input for linking widgets.
- `admin-table-row`: admin UI row for widget listings.
- `admin-form`: admin UI create/edit form.
- `admin-table`: admin UI table for browsing widgets.

## Presentation ownership

These variants render content and JSX slots without loading a Subject, choosing
its form or receiving a business mode. Domain Widgets own those operations and
select an exact presentation through their default Widget relation. RBAC owns
authenticated operations; Blog and Social own their public collections. The authentication
family shares a stateless layout within Website Builder. Localized title,
subtitle and description override its default heading, introduction and aside
body. Default images and supplementary copy remain variant-owned presentation;
CMS migration of those defaults to linked media/content is a separate follow-up.

## Ecommerce presentation

`content-ecommerce-default` renders the saved localized title, subtitle,
description, anchor and className around a rendered children slot. RBAC Widget
variants own catalog and purchase composition and select this exact record
through their default Widget relation. This presentation imports no RBAC or
Ecommerce models and performs no session, cart or order reads.

## Framework presentation

Content sections declare their full width inside generic flex relation wrappers.
Content sections, navbar and footer share a `max-w-7xl` grid with responsive
horizontal padding. Ecommerce children occupy that grid without a second card
container. Saved relation order and IDs determine content order and React keys.
The navbar uses the standard record reader; its client boundary receives only
loaded display data and rendered logo/navigation slots. Mobile navigation closes
after following a saved link or pressing Escape.

`content-hero` uses a light split layout with an h1 and square cover media.
Supplementary Feature records render only when linked. Notes belong in the
saved rich description. These presentation variants read their saved record
through the standard Widget SDK template; associations are scoped by Widget ID,
sorted by order and association ID, and rendered through their default renderer.
They contain no Framework route dispatch or domain operations. Saved Feature
associations render independently of the `children` slot. Domain consumers can
append rendered content without replacing the Widget's own Features, including
when an opaque child component eventually renders nothing.

### Icons

Content Features use the shared Phosphor Icon adapter: `file-text` ▤,
`check` ✓, `check-circle` ✓ and `plus` +. Clipboard controls keep their browser
interaction inside `ClientComponent.tsx`; the saved-record reader stays outside
that client boundary.

Lucide React supplies the navigation glyphs: Menu ☰ and X ×. They are decorative
inside buttons with localized accessible names. Slider arrows use the same
library, ArrowLeft ← and ArrowRight →. No new photographic assets are bundled.

### Account and support content

`navbar-default` and `footer-default` render their own ordered
`widgets-to-buttons-arrays` associations. Host supplies the account control as a
rendered child.

Authentication, registration, password recovery and support use saved Widget
titles, subtitles and descriptions. Their media and navigation are edited
through each Widget's File and ButtonsArray relations.

For projects upgrading from the former base variants, update the existing
Widget's `variant` through the admin or the Website Builder Widget SDK, then
export the records with the standard dump. Keep the Widget IDs and relations.
Projects with a renderer registered under the saved name in Startup can keep
that name. A custom navbar that uses Host's cart and account controls also
needs a matching entry in the Host Website Builder Widget adapter's Startup
registry.

| Former Website Builder Widget variant                                                                                                 | Current base variant             |
| ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `navbar-ai-chat`                                                                                                                      | `navbar-default`                 |
| `content-ai-chat-authentication`, `content-ai-chat-registration`, `content-ai-chat-forgot-password`, `content-ai-chat-reset-password` | `content-authentication-default` |
| `content-ai-chat-help`                                                                                                                | `content-help-default`           |
