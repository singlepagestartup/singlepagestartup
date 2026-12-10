# Subject task participants

A task has one `customer` and at most one `active` assignee. Opening an individual-service task links its configured agent and the store’s human owner as `default` participants. The agent becomes `active` when work starts. If the store has no owner, a store manager who opens the task for a customer is linked instead. A customer opening their own task in that store starts with the agent alone. If the owner placed the order, the owner also keeps a separate `customer` row.

Saving a handover switches the previous assignee to `default` and the selected participant to `active` under the task lock. Existing participants keep their relation IDs. A manager taking over for the first time receives a participant row when the assignment is saved.

An agent can finish a Decision or reply that it started before handover. This includes a reply to the customer, a stage welcome and a notice for a verified order payment. While the agent leads the task, it processes queued customer messages in order and answers each on the stage reached by the preceding message. Messages received during manual handling stay in the conversation. The agent takes new messages after the administrator saves the assignment back to it.

The `opened-by` role identifies the original caller when that person differs from the current customer. The chat uses this identity when it creates a conversation later. Social messages retain their authors across customer transfers.
