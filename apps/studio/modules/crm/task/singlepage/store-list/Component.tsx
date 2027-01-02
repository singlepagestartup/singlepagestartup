import { variant, type IComponentProps } from "./interface";
import { StoreRows } from "../../../../shared/record-table/StoreRows";
import { ListChecks } from "lucide-react";
export function Component({ tasks, en, source, onSelect }: IComponentProps) {
  const employee = source === "employee";
  return (
    <div
      data-module="crm"
      data-model="task"
      data-variant={variant}
      data-ds-block="crm.task.store-list"
      className="min-w-0"
    >
      <StoreRows
        icon={ListChecks}
        en={en}
        record={{ module: "crm", model: "task", variant }}
        title={
          employee
            ? en
              ? "Employee tasks"
              : "Задачи сотрудника"
            : en
              ? "Order tasks"
              : "Задачи заказа"
        }
        label={en ? "Task" : "Задача"}
        valueLabel={employee ? (en ? "Customer" : "Клиент") : undefined}
        empty={
          employee
            ? en
              ? "No tasks assigned."
              : "У сотрудника пока нет задач."
            : en
              ? "No tasks."
              : "Задач пока нет."
        }
        rows={tasks.map((task) => ({
          id: task.id,
          title: task.label,
          hint: task.id,
          value: employee ? task.customer : undefined,
          open: () => onSelect(task.id),
        }))}
      />
    </div>
  );
}
