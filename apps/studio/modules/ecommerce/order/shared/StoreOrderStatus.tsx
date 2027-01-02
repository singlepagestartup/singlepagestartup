import { statusLabel, type Status } from "../../store/shared/order";
export function StoreOrderStatus({
  state,
  en,
}: {
  state: Status;
  en: boolean;
}) {
  const awaiting = state === "paying" || state === "requested_cancelation";
  const label = statusLabel(state, en);
  return (
    <span
      className={
        "inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-start text-xs font-medium " +
        (awaiting
          ? "bg-amber-100 text-amber-950"
          : ["paid", "delivered", "completed"].includes(state)
            ? "bg-emerald-100 text-emerald-950"
            : "bg-muted text-muted-foreground")
      }
    >
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
      {label}
    </span>
  );
}
