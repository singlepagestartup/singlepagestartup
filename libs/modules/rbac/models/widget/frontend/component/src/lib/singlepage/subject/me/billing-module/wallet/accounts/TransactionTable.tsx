import type { ReactNode } from "react";

interface ITableProps {
  title: string;
  children: ReactNode;
}

interface IRowProps {
  label: string;
  children: ReactNode;
}

export function TransactionTable({ title, children }: ITableProps) {
  return (
    <table className="w-full table-fixed text-sm tabular-nums only:col-span-full">
      <caption className="mb-1 rounded-lg bg-muted px-3 py-2 text-left font-semibold">
        {title}
      </caption>
      <tbody className="divide-y">{children}</tbody>
    </table>
  );
}

export function TransactionRow({ label, children }: IRowProps) {
  return (
    <tr>
      <th
        scope="row"
        className="w-2/5 break-words py-3 pl-1 pr-2 text-left align-top font-normal text-muted-foreground sm:w-1/3 sm:pl-3"
      >
        {label}
      </th>
      <td className="break-words py-3 pr-1 text-right align-top font-medium sm:pr-3">
        {children}
      </td>
    </tr>
  );
}
