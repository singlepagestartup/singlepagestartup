import { useState } from "react";
import { Pencil } from "lucide-react";
import { Choice, s } from "../../../../shared/store-fields";
import {
  editOrder,
  editableStatuses,
  statusLabel,
  type Status,
  type StoreOrder,
} from "../../../store/shared/order";
import { StoreOrderStatus } from "../../shared/StoreOrderStatus";
import type { IStoreProps } from "../../../store/shared/store";

export function OrderStatus({
  order,
  data,
  en,
  update,
}: Pick<IStoreProps, "data" | "en" | "update"> & { order: StoreOrder }) {
  const [draft, setDraft] = useState<Status>();
  const states = editableStatuses(order);
  if (!draft)
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span role="status">
          <StoreOrderStatus state={order.state} en={en} />
        </span>
        {states.length > 1 && (
          <button
            type="button"
            className={s.secondary}
            onClick={() => setDraft(order.state)}
          >
            <Pencil aria-hidden />
            {en ? "Change status" : "Изменить статус"}
          </button>
        )}
      </div>
    );
  return (
    <div className="grid w-full min-w-0 gap-3 sm:flex sm:w-auto sm:flex-wrap sm:items-end">
      <Choice
        label={en ? "Order status" : "Статус заказа"}
        options={states.map((state) => [state, statusLabel(state, en)])}
        value={draft}
        onChange={(v) => setDraft(v as Status)}
      />
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          className={s.secondary}
          onClick={() => setDraft(undefined)}
        >
          {en ? "Cancel" : "Отмена"}
        </button>
        <button
          type="button"
          className={s.primary}
          disabled={draft === order.state}
          onClick={() => {
            update(editOrder(data, order.id, draft, en));
            setDraft(undefined);
          }}
        >
          {en ? "Save status" : "Сохранить статус"}
        </button>
      </div>
    </div>
  );
}
