import type {
  IWalletAdminBalance,
  IWalletAdminOperation,
  IWalletAdminRecord,
} from "@sps/billing/models/wallet/sdk/model";
import { formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { AdditionalRelations } from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";
import {
  ReadOnlyTableView,
  type IReadOnlyTableColumn,
} from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
import { TablePagination } from "@sps/shared-frontend-components/singlepage/admin-v2/table-controller/Pagination";
import Link from "next/link";
import { memo } from "react";
import type { IComponentPropsExtended } from "./interface";

interface IWalletBalanceRow extends IWalletAdminBalance {
  id: string;
}

const currencyModes = {
  single: "Single currency",
  multi: "Multiple currencies",
};

const states = {
  held: "Held",
  released: "Released",
  settled: "Settled",
  posted: "Posted",
};

function currencyCode(
  currencies: IWalletAdminRecord["currencies"],
  id: string,
) {
  return (
    currencies
      .find(({ id: currencyId }) => currencyId === id)
      ?.slug.toUpperCase() ?? id
  );
}

const WalletTables = memo(function WalletTables({
  record,
  language,
  walletHref,
  transactionHref,
}: Pick<
  IComponentPropsExtended,
  "language" | "walletHref" | "transactionHref"
> & {
  record: IWalletAdminRecord;
}) {
  const balances = record.balances.map((balance) => ({
    id: balance.currencyId,
    ...balance,
  }));
  const balanceColumns: IReadOnlyTableColumn<IWalletBalanceRow>[] = [
    {
      label: "Currency",
      cell: (row) => currencyCode(record.currencies, row.currencyId),
    },
    {
      label: "Total",
      cell: (row) => formatCurrencyAmount(row.total, language),
    },
    {
      label: "Held",
      cell: (row) => formatCurrencyAmount(row.held, language),
    },
    {
      label: "Available",
      cell: (row) => formatCurrencyAmount(row.available, language),
    },
  ];
  const operationColumns: IReadOnlyTableColumn<IWalletAdminOperation>[] = [
    {
      label: "Transaction ID",
      cell: ({ id }) =>
        transactionHref ? (
          <Link
            className="break-all font-mono hover:underline"
            href={transactionHref(id)}
          >
            {id}
          </Link>
        ) : (
          id
        ),
    },
    {
      label: "Date",
      cell: ({ createdAt }) =>
        new Intl.DateTimeFormat(language, {
          dateStyle: "medium",
          timeStyle: "short",
        }).format(new Date(createdAt)),
    },
    { label: "Purpose", cell: (row) => row.purpose },
    { label: "Status", cell: (row) => states[row.state] },
    {
      label: "Amount",
      cell: (operation) =>
        operation.movements.length ? (
          <ul className="grid gap-1">
            {operation.movements.map((movement, position) => (
              <li key={`${operation.id}:${position}`}>
                <div className="whitespace-nowrap tabular-nums">
                  {movement.direction === "debit" ? "−" : "+"}
                  {formatCurrencyAmount(movement.amount, language)}{" "}
                  {currencyCode(record.currencies, movement.currencyId)}
                </div>
                {movement.counterpartyWalletId &&
                  (walletHref ? (
                    <Link
                      href={walletHref(movement.counterpartyWalletId)}
                      className="break-all font-mono hover:underline"
                    >
                      {movement.counterpartyWalletId}
                    </Link>
                  ) : (
                    <span className="break-all font-mono">
                      {movement.counterpartyWalletId}
                    </span>
                  ))}
              </li>
            ))}
          </ul>
        ) : (
          <span className="whitespace-nowrap tabular-nums text-muted-foreground">
            {formatCurrencyAmount(operation.amount, language)}{" "}
            {currencyCode(record.currencies, operation.currencyId)}
          </span>
        ),
    },
  ];

  return (
    <>
      <section className="grid gap-3" aria-label="Currency balances">
        <h2 className="text-xl font-semibold">Currency balances</h2>
        <ReadOnlyTableView
          module="billing"
          name="wallets-to-currencies"
          type="relation"
          language={language}
          isServer={false}
          columns={balanceColumns}
          rows={balances}
          emptyMessage="No currency balances."
        />
      </section>
      <section className="grid gap-3" aria-label="Wallet operations">
        <h2 className="text-xl font-semibold">Wallet operations</h2>
        <ReadOnlyTableView
          module="billing"
          name="transaction"
          type="model"
          language={language}
          isServer={false}
          columns={operationColumns}
          rows={record.operations}
          emptyMessage="No operations on this page."
        />
      </section>
    </>
  );
});

export function Component(props: IComponentPropsExtended) {
  const { language, pagination } = props;
  const record = props.error ? undefined : props.record;
  const wallet = record?.wallet;
  return (
    <section
      className="grid min-w-0 gap-6"
      aria-label="Wallet"
      aria-busy={props.busy}
    >
      <header className="grid gap-2">
        {props.walletListHref && (
          <Link
            href={props.walletListHref}
            className="w-fit text-sm text-muted-foreground hover:underline"
          >
            Back to wallets
          </Link>
        )}
        <h1 className="text-3xl font-bold tracking-tight">Wallet</h1>
        <p className="break-all font-mono text-sm text-muted-foreground">
          {props.walletId}
        </p>
        {wallet && (
          <p className="text-sm">
            {wallet.currencyMode
              ? currencyModes[wallet.currencyMode]
              : "Currency policy unconfigured"}
          </p>
        )}
      </header>
      {props.invalidId && (
        <p role="alert" className="text-sm text-destructive">
          This wallet ID is invalid.
        </p>
      )}
      {props.error && (
        <p role="alert" className="text-sm text-destructive">
          Wallet data could not be loaded. Check your access and try again.
        </p>
      )}
      {props.busy && !record && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading wallet data…
        </p>
      )}
      {record && (
        <WalletTables
          language={language}
          record={record}
          walletHref={props.walletHref}
          transactionHref={props.transactionHref}
        />
      )}
      {pagination && (pagination.page > 1 || pagination.hasNext) && (
        <TablePagination
          canGoPrevious={!props.busy && pagination.page > 1}
          canGoNext={!props.busy && Boolean(record) && pagination.hasNext}
          onPrevious={pagination.onPrevious}
          onNext={pagination.onNext}
        >
          <span className="text-sm text-muted-foreground">
            Page {pagination.page}
          </span>
        </TablePagination>
      )}
      {wallet && (
        <AdditionalRelations
          module="billing"
          name="wallet"
          id={wallet.id}
          language={language}
        />
      )}
    </section>
  );
}
