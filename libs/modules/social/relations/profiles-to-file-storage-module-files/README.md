# Social Profiles to File Storage Module Files Relation

## Purpose

Links profiles to uploaded files (avatars, media).

## Fields

- `id`: unique identifier (UUID).
- `createdAt`: creation timestamp.
- `updatedAt`: last update timestamp.
- `variant`: display variant.
- `orderIndex`: ordering index for display.
- `className`: optional CSS class name.
- `profileId`: linked profile ID.
- `fileStorageModuleFileId`: linked file ID.

## Variants

- `default`: renders the related file using its frontend variant.
- `avatar`: displays the current profile image.
- `avatar-history`: keeps previous profile images available to administrators.
- `find`: data-fetch wrapper for querying relations.
- `admin-form`: admin create/edit form for relation fields and IDs.
- `admin-select-input`: admin select input for choosing a relation.
- `admin-table`: admin table listing relations.
- `admin-table-row`: admin row showing relation fields.
