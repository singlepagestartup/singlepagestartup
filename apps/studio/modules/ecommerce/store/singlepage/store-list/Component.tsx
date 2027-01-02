import { variant, type IComponentProps } from "./interface";
import {
  workspaceTable,
  WorkspaceNotice,
} from "../../../../shared/record-table";
import { Store, ChevronRight } from "lucide-react";
("use client");
const columns = workspaceTable.companies;
export function Component({
  en,
  list,
  returnId,
  trigger,
  onSelect,
}: IComponentProps) {
  const title = en ? "Companies" : "Компании";
  const products = en ? "Offers" : "Предложения";
  const employees = en ? "Employees" : "Сотрудники";
  return (
    <div
      data-module="ecommerce"
      data-model="store"
      data-variant={variant}
      data-ds-block="ecommerce.store.store-list"
      className="min-w-0"
    >
      {list.length ? (
        <div className={workspaceTable.card}>
          <div
            aria-hidden
            className={
              columns +
              " hidden items-center gap-x-4 px-5 py-3 sm:grid " +
              workspaceTable.header
            }
          >
            <span>{en ? "Company" : "Компания"}</span>
            <span className="text-end">{products}</span>
            <span className="text-end">{employees}</span>
            <span />
          </div>
          <ul className="divide-y divide-border" aria-label={title}>
            {list.map((company) => (
              <li
                key={company.id}
                data-module="ecommerce"
                data-model="store"
                data-id={company.id}
                data-variant={variant}
              >
                <button
                  type="button"
                  ref={returnId === company.id ? trigger : undefined}
                  onClick={() => onSelect(company)}
                  className={
                    columns +
                    " grid grid-cols-[auto_minmax(0,1fr)_1rem] items-center gap-x-4 gap-y-2 px-5 " +
                    workspaceTable.row
                  }
                >
                  <span className="col-span-2 flex min-w-0 items-center gap-3 sm:col-span-1">
                    <span className={workspaceTable.icon + " grid"}>
                      <Store aria-hidden size={20} />
                    </span>
                    <span className="grid min-w-0 gap-0.5">
                      <span className="font-semibold [overflow-wrap:anywhere]">
                        {company.title}
                      </span>
                      <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        {company.slug}
                      </span>
                    </span>
                  </span>
                  <span className="col-start-1 row-start-2 text-xs tabular-nums sm:col-start-2 sm:row-start-1 sm:text-end sm:text-sm">
                    <span className="text-muted-foreground sm:sr-only">
                      {products}{" "}
                    </span>
                    {company.productCount}
                  </span>
                  <span className="col-start-2 row-start-2 text-xs tabular-nums sm:col-start-3 sm:row-start-1 sm:text-end sm:text-sm">
                    <span className="text-muted-foreground sm:sr-only">
                      {employees}{" "}
                    </span>
                    {company.employeeCount}
                  </span>
                  <ChevronRight
                    className="col-start-3 row-start-1 text-muted-foreground group-hover:text-foreground sm:col-start-4"
                    size={16}
                    aria-hidden
                  />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <WorkspaceNotice
          icon={Store}
          title={
            en
              ? "You do not have any companies yet."
              : "У вас пока нет компаний."
          }
          description={
            en
              ? "Create a company to organise tasks for your team."
              : "Создайте компанию, чтобы вести задачи команды."
          }
        />
      )}
    </div>
  );
}
