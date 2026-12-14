# RBAC Widget Model

## Purpose

RBAC widgets provide reusable content blocks for access and account flows.

## Fields

- `id`: unique identifier (UUID).
- `className`: optional CSS class name.
- `title`: localized title.
- `subtitle`: localized subtitle.
- `description`: localized description.
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `adminTitle`: title used in admin UI.
- `slug`: URL-friendly unique identifier.

## Ecommerce scenarios

- `subject-me-ecommerce-module-product-list-default`: catalog with current-Subject purchase actions.
- `subject-me-ecommerce-module-token-find` renders the RUB deposit offer linked through the widget’s Ecommerce Widget. The customer enters the amount in rubles, selects a bank wallet and pays through checkout. The wallet page provides the separate RUB-to-USD exchange.
- `subject-me-ecommerce-module-product-overview-default`: one Product selected by `ecommerceModuleProductSlug`.
- `subject-me-ecommerce-module-category-overview-default`: Category products and their Store-specific purchase actions, selected by `ecommerceModuleCategorySlug`.
- `subject-me-ecommerce-module-store-overview-default` shows product, order and task totals on the store management home page. Each card links to its section. The task total includes all store funnels. Existing links to individual sections still work.
- `subject-me-ecommerce-module-store-settings` lets a catalog manager edit the store and its translations at `/settings`.
- `subject-me-ecommerce-module-store-orders` lists orders linked to the selected store through `stores-to-orders`. The signed-in subject must have management access to that store.

The store pages share an Ecommerce Widget through their existing
`widgets-to-ecommerce-module-widgets` links. The Widget renders the
Store's `header-default` variant above each section, with the navigation
available to the current subject.

Product overview composes its category and public seller slots through Subject
variants `ecommerce-module-product-category-default` and
`ecommerce-module-product-profile-default`, passing only the selected Product ID
and locale. Public Product content stays server-rendered; the `me` cart and
checkout actions initialize their session on the client.

Each uses the public Widget reader and its own default
widgets-to-website-builder-module-widgets association. The linked
`content-ecommerce-default` Website Builder Widget owns the block layout and
editable copy. Product cards, attributes and media remain in Ecommerce;
Subject variants provide the session and scoped cart operations. Host's Page
render-reader passes explicit resource props to the saved Widget. Each Widget
forwards its required inputs to Content and Subject views. Host holds no
scenario registry.

## Variants

- `subject-me-profile-settings`: account sections composed from separate Subject Profile, avatar, Identity and purchase components.
- `subject-me-social-module-profile-create-ai-chat`: authenticated project chooser and creation flow. Its own `widgets-to-website-builder-module-widgets` link selects the persisted Website Builder creation card. The chooser renders project links; Create project opens the original `content-ai-chat-profile-create` card with its photograph, copy and Subject form. Back to projects returns to the chooser.
- `subject-me-social-module-profile-id-settings-ai-chat`: project settings for the explicitly selected Profile/Chat.
- `subject-me-social-module-profile-id-chat-id-thread-create-ai-chat`: Thread creation within a selected, connected project.
- `subject-me-social-module-profile-id-chat-id-thread-id-ai-chat`: checks access to the project and opens the corresponding Social thread. New projects and existing bookmarks use the same chat navigation and thread context.
- `subject-me-authentication-*-default`: the sign-in, registration, recovery and reset Widgets each select their Website Builder frame and pass the matching mode to the Subject authentication form.

The authentication, project creation and Help Widgets read content links by their own Widget ID. The default relation resolves the linked Website Builder record and forwards the form slot. Subject handles authenticated SDK calls. Host supplies route IDs and locale.

- `subject-me-crm-module-form-request-create`: Help owns an explicit Website
  Builder content link and an explicit CRM Widget link. The latter's
  `widgets-to-forms` selects the exact `crmModuleFormId` passed to the Subject.
  Form → Step → Input owns the fields; RBAC owns authenticated submission.

The admin-v2 Widget form exposes Website Builder and CRM relation tabs. A Widget that expects one content link displays an error when it finds zero or multiple links.
The project chooser keeps the original creation photograph, copy and form.

Landing's interactive walkthrough belongs to Website Builder and needs no
Social Chat record. Host forwards Navbar presentation flags; RBAC Subject owns
the session, project selector and account controls.

- `default`: placeholder widget view.
- `find`: data-fetch wrapper for querying widgets.
- `admin-form`: admin create/edit form for localized fields and metadata.
- `admin-select-input`: admin select input for choosing a widget.
- `admin-table`: admin table listing widgets.
- `admin-table-row`: admin row showing widget fields.

### Upgrading saved variants

For projects using a former base variant, set the existing Widget's `variant`
through the admin or the RBAC Widget SDK, then export it with the standard
dump. Keep the Widget IDs and their links to content and forms. A project with
its own renderer registered under the saved name in Startup can keep that name.

| Former RBAC Widget variant                          | Current base variant                                  |
| --------------------------------------------------- | ----------------------------------------------------- |
| `subject-me-crm-module-form-support-ai-chat`        | `subject-me-crm-module-form-request-create`           |
| `subject-me-authentication-select-method-ai-chat`   | `subject-me-authentication-select-method-default`     |
| `subject-me-authentication-registration-ai-chat`    | `subject-me-authentication-registration-default`      |
| `subject-me-authentication-forgot-password-ai-chat` | `subject-me-authentication-forgot-password-default`   |
| `subject-me-authentication-reset-password-ai-chat`  | `subject-me-authentication-reset-password-default`    |
| `framework-service-list`                            | `subject-ecommerce-module-service-list-default`       |
| `framework-service-detail`                          | `subject-ecommerce-module-service-detail-default`     |
| `framework-service-consultant`                      | `subject-ecommerce-module-service-consultant-default` |

## Functional and presentation composition

Authentication, registration, recovery, project creation and support use their
own RBAC Widget variants. Each reads its saved Widget links by widgetId and
renders the standard default relation. The linked Website Builder variant owns
its layout and content; the RBAC variant supplies its Subject form as children.
There is no relation-specific business mode. Sign-in, registration, forgot and
reset password have independent Website Builder presentations and may share a
stateless layout inside that model. A stored copy/image change does not add a
new RBAC variant. Shared content is forked before assigning distinct layouts,
so changing registration does not alter sign-in.

### Page context and migrated compositions

AI Chat workspace/settings Widgets accept `socialModuleProfileId`,
`socialModuleChatId` and `socialModuleThreadId`. Subject overview and product
views accept `subjectSlug`; Ecommerce views accept module-qualified slugs.
Host selects these values inside Page's render callback. No Widget, relation,
Content or client view accepts the complete routing map. A missing required
value cannot become an unfiltered collection read. RBAC imports no Host reader.
Standalone callers supply the same explicit resource inputs.
Legacy Subject list/overview, identity settings and product/order compositions
also live here; their functional Content sits beside the owning Widget view.
The saved Widget IDs, localized content and relation records are unchanged.

## Current-Subject chat Widgets

`subject-me-social-module-profile-chat-list-default` and
`subject-me-social-module-profile-chat-overview-default` live under
`singlepage/subject/me/social-module/profile/chat/`. Each accepts explicit
`socialModuleChatId` and `socialModuleThreadId` inputs from Host. Content mounts the Subject me-reader with `isServer={false}`;
public frame configuration can remain server-rendered on cached Host pages.
A missing Chat ID leaves the overview reader unmounted.

Each saved RBAC Widget has its own default
`widgets-to-website-builder-module-widgets` link to a
`content-social-chat-default` frame. The two operations share the renderer,
while independent frame records preserve their original copy and class names.
The frame renders the supplied JSX without adding headings that were absent
from the original Social wrappers. Host contains no chat Subject callbacks.

The list selects one owned acting Profile and requests a single Subject-wide
Chat collection. Shared chats appear once even when several owned Profiles
participate. Participant data is included in the collection response; loaded
rows use `dataSource="props"` instead of individual detail queries.

## CRM contact form

`subject-me-crm-module-form-request-create` owns the Framework contact operation.
Its exact `widgets-to-website-builder-module-widgets` link selects the saved
`content-feature-find-row` frame. Its exact `widgets-to-crm-module-widgets`
link selects the CRM Widget; that Widget's ordered `widgets-to-forms` links
select the real Forms. The default Website Builder relation renders the Subject
form as children. No second CRM presentation wraps that slot.

The current-Subject request operation retains schema-driven Steps, Inputs,
Options, submissionId and separate Request/notification results. Host dispatches
the saved RBAC Widget through its ordinary module bridge. Existing direct CRM
blocks keep the legacy Host CRM composition for compatibility.

## Publishing from the account menu

The account menu and Profile settings link to **My publications**.
In Admin, open **Host → Pages** and search for `Author`. These five
`noindex` records share the site layout. Each has its own Host Widget,
external RBAC Widget and Website Builder Widget.

| Page URL pattern                                                           | RBAC Widget variant                            |
| -------------------------------------------------------------------------- | ---------------------------------------------- |
| `/rbac/subjects/publications`                                              | `subject-me-blog-module-publication-workspace` |
| `/rbac/subjects/publications/[social.profiles.id]`                         | `subject-me-blog-module-publication-workspace` |
| `/rbac/subjects/publications/[social.profiles.id]/new`                     | `subject-me-blog-module-publication-editor`    |
| `/rbac/subjects/publications/[social.profiles.id]/edit/[blog.articles.id]` | `subject-me-blog-module-publication-editor`    |
| `/rbac/subjects/publications/[social.profiles.id]/products`                | `subject-me-blog-module-publication-products`  |

Follow **Page → Widgets → External Widgets**. Select the RBAC module and
the functional Widget instance. Its default Website Builder relation must
point to one presentation Widget with a children slot. The supplied
`content-ecommerce-default` records carry the localized page headings.
Edit that instance to change copy for just one page. Host reads the named
segments and passes the two IDs to the functional component. If a project
changes these URL patterns, update the Subject SDK's `publicationHref`
navigation helper to match.

The three Widgets render no private data in public Markdown. The authenticated
Subject client loads the workspace for the selected profile. See the
[author access rules](../subject/README.md#author-publications).
