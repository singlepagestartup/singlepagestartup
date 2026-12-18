# CRM Request Model

## Purpose

Requests store submitted form payloads for CRM processing.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `payload`: submitted request payload (JSON).

## Variants

- `default`: placeholder request view.
- `find`: data-fetch wrapper for querying requests.
- `admin-form`: admin create/edit form for request payload.
- `admin-select-input`: admin select input for choosing a request.
- `admin-table`: admin table listing requests.
- `admin-table-row`: admin row showing request fields.

## Validated submissions

Guests and signed-in users submit forms through the [current Subject](../../../rbac/models/subject/README.md#crm-submissions)
with an active access JWT. The Request API provides admin CRUD.
`IRequestSubmission` carries a UUID `submissionId` and the IDs of each Step
and Input. RBAC checks the submitted IDs, required fields and value types
against the Form's linked Steps, Inputs and Options. The server supplies
labels, Form metadata and selected Option records from those definitions.

The internal CRM Form service creates the Request and Form–Request relation in
one database transaction. Service and repository clones retain the effective
Startup prototypes and share the transaction without changing singleton
repositories. A transaction-scoped advisory lock serializes a key derived from
Subject, Form and submission ID. The stored digest rejects reuse with different
values. Repeated identical submissions return the same Request.

PostgreSQL capture records Request and Form–Request writes in the same
transaction. The shared dispatcher invalidates registered reads and bridges
legacy subscribers. Submissions require no publisher registration in the API
host. Notification delivery remains outside the database transaction.

The response includes `submissionResult.saved`, `requestId`, `formId`,
`notificationStatus` and `replayed`. The status records the outcome at
submission time. A missing contact for one channel is skipped. When no
delivery is possible or any scheduling attempt fails, the receipt reports
`failed`. Pending notifications report `queued`, and `sent` requires all
scheduled notifications to have been sent. The Request keeps a temporary
`notificationRetry` record in its payload until scheduling finishes. The record
contains hashes of completed recipient and template pairs and their combined
status. The jobs and this record commit together. If that write fails, the
Request survives and its receipt reports `failed`.

Retrying the same submission resumes unfinished scheduling under the submission
lock. Notification owns subsequent provider retries. See [Subject CRM submissions](../../../rbac/models/subject/README.md#crm-submissions)
for recipient selection and delivery configuration.

Submission creation and linking belong to [Form](../form/README.md#submission-transaction).
Request exposes transaction-scoped operations that preserve startup overrides;
it does not know which Forms own it.
