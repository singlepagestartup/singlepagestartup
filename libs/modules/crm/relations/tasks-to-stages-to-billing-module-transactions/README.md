# Task event transactions

A customer hold or independent transfer uses the `work` variant to link its transaction to the triggering task event. A task-wide operation uses `task-scope` on its opening event. The writer verifies that the referenced event belongs to the task. An independent reservation can carry its approved spending limits on this link. The `budget-stage` variant links a stage-funded independent reservation to its stage.

For agent calls RBAC Execution owns the budget scope and the links to the originating stage and reservation. Later payouts, collections and releases can be traced through Billing to their reservation.
