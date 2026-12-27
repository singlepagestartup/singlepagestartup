# admin-v2/form

## Purpose

Base form layout for admin-v2 (header, body, footer, submit button).
Shared layer separates infrastructure (server/client data loading) from pure UI rendering.

## Runtime mode

- `index.tsx` chooses server/client branch, wires Provider/API, and fallback.
- `client.tsx` / `server.tsx` hydrate entity by `data.id`.
- `ClientComponent.tsx` renders UI only.

## Key props

- `variant`, `module`, `name`, `type` — form metadata.
- `data` — entity payload (for edit flows it can start with `{ id }`).
- `form` — `react-hook-form` instance.
- `status` — visual submit state.
- `children` — form fields and relation blocks.
- The shared form starts with the public GET checkbox checked on create.
  Startup may override its initial state with `defaultPublicRead`.

The client provider scopes the choice to the form's SDK collection.
The form saves the record first. With the box checked it passes the
collection route and returned ID to the Subject SDK method
`createPublicReadPermission`. If this request fails, Retry sends only that
request. Editing a record leaves its existing RBAC permission unchanged.

### `isServer` + `onSubmit` contract

- If `onSubmit` is provided, `isServer` must be `false`.
- If `onSubmit` is omitted, `isServer` can be either runtime mode.

## Minimal example

```tsx
<Form isServer={false} variant="admin-v2-form" module="ecommerce" name="product" type="model" form={form} status="idle" onSubmit={handleSubmit}>
  <Fields />
</Form>
```

## Editing from a public page

Host supplies the selected record through `EditorContext` and opens the registered
form with `data={{ id }}`. The client reader loads the record through the form’s
SDK. A missing record, a mismatched ID or a failed `canEdit` check leaves the
editor unavailable. The shared form checks the module, name and type before
showing any controls. Set `type="relation"` on relation forms.

The owning form keeps its validation, submit handler and SDK callbacks.
Use the standard form state hook and pass its status to the shared form.

```tsx
const { status } = useGetAdminFormState({ updateEntity, createEntity });
```

The hook reports the selected record’s update through `AdminFormUpdateContext`.
The shared form clears this context for its children so a nested save leaves
the parent open. An API error or a response with another ID keeps the form open.
The editor asks for confirmation before deleting a record. Confirming calls the same SDK’s `delete`
mutation with the selected ID. The API authorizes both operations.

Nested forms and regular Admin V2 routes keep their own actions. Host supplies
the relation tables through the existing relation provider.
