"use client";

import { memo, useState } from "react";
import { api as subjectsToBillingModuleTransactionsApi } from "@sps/rbac/relations/subjects-to-billing-module-transactions/sdk/client";
import type { ISubjectTransactionParticipants } from "@sps/rbac/relations/subjects-to-billing-module-transactions/sdk/model";
import { Button } from "@sps/shared-ui-shadcn";

const pageSize = 25;
const columns = [
  ["transactionId", "Transaction"],
  ["storeId", "Store"],
  ["subjectId", "Subject"],
  ["variant", "Variant"],
  ["senderId", "Sender"],
  ["recipientId", "Recipient"],
  ["advanceRecipientId", "Advance recipient"],
] as const satisfies ReadonlyArray<
  readonly [keyof ISubjectTransactionParticipants, string]
>;

const Row = memo(function Row({
  row,
}: {
  row: ISubjectTransactionParticipants;
}) {
  return (
    <tr
      className="border-b align-top"
      data-module="rbac"
      data-relation="subjects-to-billing-module-transactions"
      data-id={row.id}
      data-variant="admin"
    >
      {columns.map(([key]) => (
        <td key={key} className="px-3 py-2 font-mono text-xs">
          {row[key] ?? "—"}
        </td>
      ))}
    </tr>
  );
});

export function Component() {
  const [page, setPage] = useState(0);
  const query = subjectsToBillingModuleTransactionsApi.findParticipants({
    params: {
      limit: pageSize + 1,
      offset: page * pageSize,
      orderBy: {
        and: [
          { column: "createdAt", method: "desc" },
          { column: "id", method: "desc" },
        ],
      },
    },
  });
  const rows = query.isSuccess ? (query.data ?? []) : [];
  return (
    <section aria-label="Subject transactions" className="grid min-w-0 gap-3">
      <h2 className="text-lg font-semibold">Subject transactions</h2>
      {query.isPending && <p role="status">Loading…</p>}
      {query.isError && <p role="alert">{query.error.message}</p>}
      {query.isSuccess && !rows.length && <p>No records</p>}
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                {columns.map(([key, label]) => (
                  <th scope="col" key={key} className="border-b px-3 py-2">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, pageSize).map((row) => (
                <Row key={row.id} row={row} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(page > 0 || rows.length > pageSize) && (
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            disabled={rows.length <= pageSize}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </section>
  );
}
