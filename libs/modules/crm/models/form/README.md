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

Clients submit forms through `POST /api/rbac/subjects/:id/crm-module/form/:crmModuleFormId/request`
with a bearer JWT for the Subject in the path. Anonymous visitors use the JWT
issued for their anonymous Subject. The CRM Form and Request APIs expose
standard admin CRUD.

The Subject service calls the internal `form.submit` operation. It creates a
Request and its FormsToRequests association through the effective services in
one transaction under a submission-key advisory lock. Concurrent retries with
the same values return the same Request. Reusing the key with different values
returns a conflict. A failure in the relation write or the submission callback
rolls back both rows and their consistency events.
