import type { IModel as Transaction } from "@sps/billing/models/transaction/sdk/model";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { AdditionalRelations } from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";
import {
  ReadOnlyTableView,
  type IReadOnlyTableColumn,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";
import Link from "next/link";
import type { IComponentPropsExtended } from "./interface";

interface ITransactionWalletRoleRow {
  id: string;
  role: string;
  walletId: string;
}

const walletRoles = [
  ["senderWalletId", "Sender"],
  ["recipientWalletId", "Recipient"],
  ["providerWalletId", "Provider"],
  ["advanceRecipientWalletId", "Advance recipient"],
] as const;

export function Component(props: IComponentPropsExtended) {
  const base = `/${props.language}${ADMIN_BASE_PATH}/billing`;
  const transaction =
    props.status === "success" ? props.transaction : undefined;
  const wallets =
    props.walletsStatus === "success" ? props.transactionsToWallets : undefined;
  const roles = walletRoles.flatMap(([field, role]) => {
    const walletId = wallets?.[field];
    return walletId ? [{ id: field, role, walletId }] : [];
  });
  const transactionColumns: IReadOnlyTableColumn<Transaction>[] = [
    {
      label: "Date",
      cell: ({ createdAt }) =>
        new Date(createdAt).toLocaleString(props.language),
    },
    { label: "Purpose", cell: (row) => row.purpose },
    { label: "Operation", cell: (row) => row.operationType ?? row.kind },
    { label: "State", cell: (row) => row.state },
    {
      label: "Amount",
      cell: (row) => (
        <span className="tabular-nums">
          {formatCurrencyAmount(row.amount, props.language)}{" "}
          {props.currencyCode ?? row.currencyId}
        </span>
      ),
    },
  ];
  const walletColumns: IReadOnlyTableColumn<ITransactionWalletRoleRow>[] = [
    { label: "Role", cell: (row) => row.role },
    {
      label: "Wallet ID",
      cell: ({ walletId }) => (
        <Link
          className="break-all font-mono hover:underline"
          href={`${base}/wallet/${walletId}`}
        >
          {walletId}
        </Link>
      ),
    },
  ];

  return (
    <section className="grid min-w-0 gap-6" aria-label="Transaction">
      <header className="grid gap-2">
        <Link
          href={`${base}/transaction`}
          className="w-fit text-sm text-muted-foreground hover:underline"
        >
          Back to transactions
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">Transaction</h1>
        <p className="break-all font-mono text-sm text-muted-foreground">
          {props.transactionId}
        </p>
      </header>
      {props.invalidId && <p role="alert">This transaction ID is invalid.</p>}
      {props.status === "error" && !props.invalidId && (
        <p role="alert">Could not load the transaction.</p>
      )}
      {props.status === "pending" && <p role="status">Loading transaction…</p>}
      {props.status === "success" && !transaction && (
        <p>Transaction not found.</p>
      )}
      {transaction && (
        <>
          <ReadOnlyTableView
            module="billing"
            name="transaction"
            type="model"
            language={props.language}
            isServer={false}
            columns={transactionColumns}
            rows={[transaction]}
          />
          <AdditionalRelations
            module="billing"
            name="transaction"
            id={transaction.id}
            language={props.language}
            sections={[
              {
                id: "transactions-to-wallets",
                title: "Wallets",
                content: (
                  <>
                    {props.walletsStatus === "pending" && (
                      <p role="status">Loading wallets…</p>
                    )}
                    {props.walletsStatus === "error" && (
                      <p role="alert">Could not load linked wallets.</p>
                    )}
                    {props.walletsStatus === "success" && (
                      <ReadOnlyTableView
                        module="billing"
                        name="transactions-to-wallets"
                        type="relation"
                        language={props.language}
                        isServer={false}
                        columns={walletColumns}
                        rows={roles}
                        emptyMessage="No linked wallets."
                      />
                    )}
                  </>
                ),
              },
            ]}
          />
        </>
      )}
    </section>
  );
}
