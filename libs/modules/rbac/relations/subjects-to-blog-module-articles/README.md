# RBAC Subjects to Blog Module Articles Relation

## Purpose

Links subjects to blog articles.

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `orderIndex`: ordering index for display.
- `className`: optional CSS class name.
- `subjectId`: linked subject ID.
- `blogModuleArticleId`: linked article ID.

## Variants

- `default`: renders the related article using its frontend variant.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.

The `publication` variant identifies an article created in My publications.
Authoring also requires one matching Profile–Article link and current ownership
of that profile. A default link alone does not grant editor access.
