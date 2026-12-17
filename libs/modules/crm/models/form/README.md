# CRM Form Model

## Purpose

Forms define multi-step CRM data collection flows with localized metadata.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `title`: localized title.
- `subtitle`: localized subtitle.
- `description`: localized rich description.
- `className`: optional CSS class name.
- `adminTitle`: title used in admin UI.
- `slug`: URL-friendly unique identifier.

## Variants

- `request-fields-default` renders the selected Form’s steps and inputs in their saved order. RBAC supplies field values, handles submission and renders the submit button. The linked Website Builder Widget supplies the heading and page layout.

- `default`: wrapper that renders child form content.
- `find`: data-fetch wrapper for querying forms.
- `admin-form`: admin create/edit form for localized fields and metadata.
- `admin-select-input`: admin select input for choosing a form.
- `admin-table`: admin table listing forms.
- `admin-table-row`: admin row showing form fields.

When upgrading a project that used the base `support-ai-chat` Form, set
the existing Form's `variant` to `request-fields-default` in the admin or
through the Form SDK. Keep its ID and Step relations, then export the Form
with the standard dump. A project with its own `support-ai-chat` renderer
registered in Startup can keep that name.

## Submission transaction

`form.submit` owns creation of a Request and its FormsToRequests association.
Both effective services run in one transaction under the submission-key advisory
lock. Concurrent retries return the same Request; a different digest is rejected.
A relation failure rolls back both rows and their consistency events.
Request keeps submission lookup and notification-status updates, without importing
FormsToRequests. Direct callers move `request.submit` to `form.submit`; Subject's
form-request API and payload stay unchanged.

### Direct submissions

Send `POST /api/crm/forms/:id/requests` as multipart with JSON in `data` and an
optional `submissionId` alongside it. Pass the same top-level `submissionId` to
the server SDK on every retry of one submission. If omitted, each call gets a
new ID. The direct endpoint and the Subject endpoint use separate scopes.

The direct endpoint returns the same `formsToRequests` entry for the same form,
verified sender and input. Reusing an ID with different values returns HTTP 409.
Without a verified sender the first request can succeed, but a replay returns
409 without the previous receipt. A Request, its form link and each configured
recipient's delivery job commit together. Delivery runs after commit. A retry
does not send a second notification or open another task.
