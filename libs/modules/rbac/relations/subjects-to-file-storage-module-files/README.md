# Subject file ownership

The `owner` relation links one Subject to a File Storage file. It stores the
Subject ID in `subjectId` and the File ID in `fileStorageModuleFileId`. A file
can have several Subject links. Deleting either record removes the link.

RBAC creates the link when a Subject uploads a training or customer work
attachment and when an assignee publishes an order result. The file and its
owner link are saved in the same transaction. For a new personal upload,
Subject grants the owner's personal role GET and HEAD on the exact content
path. Each protected file read checks the corresponding permission. Creating
an ownership link alone grants no access to the file contents.

The REST collection is `/api/rbac/subjects-to-file-storage-module-files`.
Standard [CRUD permissions](../../models/permission/README.md#role-less-permissions)
control reads and direct writes to the relation.

The Subject admin form lists owned file IDs and the metadata that the operator can read. Opening the list reads file records through the File SDK.

A `publication-owner` link belongs to a private upload in My publications.
The reader checks the corresponding article, its profile and the current
owner. This marker grants no independent right to read an unattached file.
