import { profileType } from "../../shared/profileType";
import { variant, type IComponentProps } from "./interface";
import { Plus, UserRound } from "lucide-react";
import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";
import { StoreRows } from "../../../../shared/record-table/StoreRows";
export function Component({ data, en, navigate }: IComponentProps) {
  const employees = en ? "Employees" : "Сотрудники";
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-variant={variant}
      data-ds-block="rbac.subject.store-employee-list"
      className="min-w-0"
    >
      <StoreRows
        icon={UserRound}
        en={en}
        record={{ variant, module: "rbac", model: "subject" }}
        title={employees}
        label={en ? "Employee" : "Сотрудник"}
        valueLabel={en ? "Profile variant" : "Вариант профиля"}
        placeholder={en ? "Name or profile slug" : "Имя или адрес профиля"}
        empty={en ? "No employees yet." : "Сотрудников пока нет."}
        action={
          <button
            type="button"
            className={styles.primary}
            onClick={() => navigate("employeeCreate")}
          >
            <Plus aria-hidden />
            {en ? "Add employee" : "Добавить сотрудника"}
          </button>
        }
        rows={data.crm.people.map((person) => ({
          id: person.id,
          title: person.name,
          hint: "@" + (person.slug || person.id),
          image: person.photo,
          value: profileType(person.kind, en),
          open: () => navigate("employeeDetail", person.id),
        }))}
      />
    </div>
  );
}
