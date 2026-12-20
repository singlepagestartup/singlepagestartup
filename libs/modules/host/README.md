# Host Module

## 1. Purpose of the Module

The Host module serves as the core of the project, acting as the central hub that connects and orchestrates all other modules. It manages the structure and display of content across the project.

### It solves the following tasks:

- Manages page structure and layout (`page`, `layout`)
- Handles metadata for SEO and page information (`metadata`)
- Provides widget management and display (`widget`)
- Connects external widgets from other modules (`widgets-to-external-widgets`)
- Organizes content hierarchy and relationships

---

## 2. Models

| Model                                   | Purpose                                       |
| --------------------------------------- | --------------------------------------------- |
| [layout](./models/layout/README.md)     | Defining page layouts and templates           |
| [metadata](./models/metadata/README.md) | Handling SEO and page metadata                |
| [page](./models/page/README.md)         | Managing website pages and their structure    |
| [widget](./models/widget/README.md)     | Widget placement containers and configuration |

---

## 3. Relations

| Relation                                                                                             | Purpose                                      |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| [layouts-to-widgets](./relations/layouts-to-widgets/README.md)                                       | Connect layouts to widgets and order them    |
| [pages-to-file-storage-module-files](./relations/pages-to-file-storage-module-files/README.md)       | Attach files and social covers to pages      |
| [pages-to-layouts](./relations/pages-to-layouts/README.md)                                           | Connect pages to layouts and order them      |
| [metadata-to-file-storage-module-files](./relations/metadata-to-file-storage-module-files/README.md) | Attach fallback social covers to Metadata    |
| [pages-to-metadata](./relations/pages-to-metadata/README.md)                                         | Connect pages to metadata entries            |
| [pages-to-widgets](./relations/pages-to-widgets/README.md)                                           | Connect pages to widgets and order them      |
| [widgets-to-external-widgets](./relations/widgets-to-external-widgets/README.md)                     | Link host widgets to external module widgets |

---

## Editing a public page

Sign in as an admin. The floating control opens the embedded Admin V1 panel
or the localized Admin V2 route. Edit mode starts off. Turn it on and select
a component. The picker shows the selected branch first. Use the record name,
visible text or ID to find another placement. The existing Admin V2 form opens
beside the page. Deleting a model affects every use of it. Deleting a relation
removes only that row, which can itself appear in several places.

The toolbar starts at the bottom center. On small screens it sits above
the corner buttons. Drag the dotted handle or focus it and use the arrow
keys. Hold Shift for larger steps. Double-click the handle or press Home
to reset. Host keeps the position in this tab across navigation and reloads
for the current sign-in. A new session starts at the default position.

See [Visual editor](../../shared/frontend/components/src/lib/singlepage/admin-v2/visual-editor/README.md)
for the wrapper contract, module registration and Startup overrides.

## Use cases

- Creating and managing project pages
- Defining page layouts and structures
- Managing SEO metadata
- Displaying widgets and content
- Integrating content from other modules
- Building complex page hierarchies

### Publishing content widgets:

Host widgets are containers and pointers. They do not store content themselves. To render content on a page, you must connect a `host` widget to an external widget (for example, `website-builder`).

Step-by-step:

1. Create the content widget in its source module
   (for example, `website-builder` -> `widget`).
2. Create a `host` -> `widget` (container/slot).
3. Link them via `widgets-to-external-widgets`:
   - `widgetId` = id of the host widget
   - `externalModule` = "website-builder" (or other module)
   - `externalWidgetId` = id of the content widget
4. Attach the host widget to a page via `pages-to-widgets`.

If you only create a Host widget, nothing will render because it has no
external content connected.

### MCP host graph traversal:

MCP content-management tools can preview the same composition path used by the frontend: resolve `host.page` by URL, read ordered `pages-to-widgets` rows, load the linked `host.widget`, read `widgets-to-external-widgets`, then load the supported external module widget such as `blog.widget`.

MCP callers must forward the same auth accepted by the frontend/API path, such as `Authorization: Bearer <jwt>` or `X-RBAC-SECRET-KEY`; the MCP server does not source root access from its own `.env`.

Use the graph preview result ids for follow-up updates. Locale-specific external widget changes should use localized field updates so one locale key is merged without replacing sibling locales.

### External widget sources:

You can connect host widgets to content widgets from these modules:

- `analytic`
- `billing`
- `blog`
- `crm`
- `ecommerce`
- `file-storage`
- `notification`
- `rbac`
- `social`
- `startup`
- `website-builder`

### The problem it solves:

Provides a unified system for managing and displaying content from various modules, ensuring consistent structure and organization across the project while maintaining flexibility and extensibility.
