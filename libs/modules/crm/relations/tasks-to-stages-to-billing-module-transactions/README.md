# Task event transactions

The `work` variant connects a Billing transaction to the CRM task history entry that triggered the run. The writer checks that the history entry belongs to the same task as the funded work. The run budget uses this link to count all paid steps in that run.
