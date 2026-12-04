# Execution subject roles

An Execution can have several Subjects, and each Subject can take part in several
Executions. The work service records the requesting and executing Subjects with
the `requester` and `executor` variants. Its originating participants have
`origin: true`. Projects can store additional participant roles on this relation.
Billing records identify who funded the work and who received each payment.
