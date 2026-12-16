# Subject file ownership

The `owner` relation links one Subject to a File Storage file. It stores the
Subject ID in `subjectId` and the File ID in `fileStorageModuleFileId`. A file can have several Subject links. Each Subject linked
as `owner` can read its protected content. Deleting either record removes the link.

RBAC creates the link when a Subject uploads a training or customer work
attachment and when an assignee publishes an order result. The file and its
owner link are saved in the same transaction. Protected file reads use the link
to authorize the owner. Another Subject can read the file with an explicit role
grant for the exact protected content path and method.

The REST collection is `/api/rbac/subjects-to-file-storage-module-files`.
Reads require an RBAC role. Direct writes require the operator credential.

The Subject admin form lists owned file IDs and the metadata that the operator can read. Opening the list reads file records through the File SDK.

A `publication-owner` link belongs to a private upload in My publications.
The reader checks the corresponding article, its profile and the current
owner. This marker grants no independent right to read an unattached file.
