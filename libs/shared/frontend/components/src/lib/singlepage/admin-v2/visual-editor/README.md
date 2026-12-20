# Visual editor

Host mounts the editor for an authenticated admin who turns on edit mode.
The page keeps its server readers. Entering edit mode loads the Admin V2
registry. Selecting Edit on a wrapper mounts the form and reads the record.

## Selection

Use the component’s existing element. Give it `data-module`, exactly one of
`data-model` and `data-relation`, its own UUID in `data-id` and the rendered
`data-variant`. Keep rich text inside `.prose` or mark its container with
`data-editor-ignore`. Attributes identify records on the screen. They never
supply an API route, credentials or permission.

The nearest wrapper owns the hit. With `display: contents`, a visible child
provides the outline bounds. The picker preserves each occurrence even if
two instances share a UUID. Selecting a record pins it until the next click
or Escape. The keyboard command after the Admin control selects a first
record, then the picker offers search and arrow navigation.

The picker starts with the selected record and its visible descendants.
It then lists the nearest parents and the rest of the page. Select an
article to see its cover link and File together, or point directly at the
image to select the File. Change the link to replace that article’s cover.
Editing the File affects every placement of the file. The article form
owns fields such as title and description.

Host opens a relation by its own ID. If the page renders one or both
endpoints, it checks them against the loaded record in either direction.
The Admin V2 catalog resolves the target module for a polymorphic widget.
Refresh a stale placement before editing.

## Form discovery

The editor uses the effective Admin V2 `modelForms` and `relationBindings`
from each module, including Startup overrides. Every editable form is
available automatically. A read-only view or a relation without an editable
`renderForm` stays visible in the picker with Edit disabled. The form
applies the relation’s `canEdit` rule to the loaded record.

Use the [shared form](../form/README.md#editing-from-a-public-page) and the
owning SDK. When changing the Admin V2 catalog, run
`npm run admin-v2:relations:generate` and `npm run admin-v2:relations:check`.
Verify a repeated placement, permission errors, saving and deletion on a
test page and in Admin V2.

The confirmation explains the effect of deleting a model or a link by
default. To specialize that text, export `editor` of type `IEditorPolicy`
from `libs/modules/<module>/frontend/component/src/lib/admin-v2/relations/editor.ts`.
Provide Russian and English text under `model[name]` or `relation[name]`.
Project overrides in `startup-editor.ts` may replace the text or explicitly
disable a record type with `false`. Omit an entry to inherit the default.

The API authorizes the write. A successful mutation refreshes the server
tree. If a deleted record is still present, Host retries the read once.
The success notification also lets the admin refresh the page after delayed
cache invalidation. Neither path repeats the write.

The Host preset exposes `--editor-outline` and `--editor-edge` for the
two strokes of the dashed outline.
