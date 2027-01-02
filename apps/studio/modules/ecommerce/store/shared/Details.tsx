import { Pencil } from "lucide-react";
import { s, stack } from "../../../shared/store-fields";
import type { ReactNode } from "react";
export function Details({
  title,
  edit,
  onEdit,
  children,
}: {
  title: string;
  edit: string;
  onEdit: () => void;
  children: ReactNode;
}) {
  return (
    <div className={stack}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={s.title + " [overflow-wrap:anywhere]"}>{title}</h2>
        <Edit label={edit} onClick={onEdit} />
      </div>
      {children}
    </div>
  );
}
export function Edit({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className={s.primary} onClick={onClick}>
      <Pencil />
      {label}
    </button>
  );
}
