import { workspaceTable as table } from "../../../../shared/record-table";
import { money } from "../../../store/shared/catalog";
import { type IOrderLine, type IStoreProps } from "../../../store/shared/store";

import {
  total,
  lineTotal,
  paidAmount,
  type Payment,
} from "../../../store/shared/order";
export function OrderTable({
  en,
  items,
  navigate,
  payment,
}: {
  en: boolean;
  items: IOrderLine[];
  navigate: IStoreProps["navigate"];
  payment?: Payment;
}) {
  const labels = en
    ? ["Item", "Unit price", "Quantity", "Subtotal"]
    : ["Позиция", "Цена за единицу", "Количество", "Сумма"];

  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-border">
      <table className="block w-full text-sm md:table md:table-fixed">
        <thead className={"hidden md:table-header-group " + table.header}>
          <tr>
            {labels.map((x) => (
              <th
                key={x}
                className="p-4 text-end font-medium first:w-[48%] first:text-start"
              >
                {x}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="block divide-y divide-border md:table-row-group">
          {items.map((row) => (
            <tr
              key={row.id}
              className="grid grid-cols-3 gap-y-3 p-4 md:table-row"
            >
              <td className="col-span-full md:p-4">
                <div className="flex min-w-0 items-start gap-3">
                  {row.photo && (
                    <img
                      src={row.photo}
                      alt={row.title}
                      className="size-16 shrink-0 rounded-xl bg-muted object-cover sm:size-20"
                    />
                  )}
                  <div className="grid min-w-0 gap-1">
                    <button
                      type="button"
                      className="w-fit cursor-pointer text-start font-semibold hover:underline"
                      onClick={() => navigate("productDetail", row.id)}
                    >
                      {row.title}
                    </button>
                    <span className="text-xs text-muted-foreground">
                      {row.sku}
                    </span>
                    <p className="whitespace-pre-line text-sm leading-5 text-muted-foreground">
                      {row.description}
                    </p>
                  </div>
                </div>
              </td>
              {[
                money(row.price, row.currency, en),
                row.quantity,
                money(lineTotal(row).toString(), row.currency, en),
              ].map((value, k) => (
                <td
                  key={k}
                  className="text-end font-medium tabular-nums md:p-4"
                >
                  <span className="block text-xs text-muted-foreground md:hidden">
                    {labels[k + 1]}
                  </span>
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="grid gap-2 border-t border-border bg-muted/40 p-4">
        <div className="flex justify-between font-semibold">
          <span>{en ? "Order total" : "Итого"}</span>
          <span>{total(items, en)}</span>
        </div>
        <div className="flex justify-between text-muted-foreground">
          <span>{en ? "Paid" : "Оплачено"}</span>
          <span>{paidAmount(payment, items, en)}</span>
        </div>
      </div>
    </div>
  );
}
