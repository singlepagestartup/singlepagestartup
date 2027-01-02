import { Component as BillingModuleWallet } from "../../../../billing/wallet";
import { profileType } from "../../shared/profileType";
import { Component as CrmModuleTask } from "../../../../crm/task";
import { variant, type IComponentProps } from "./interface";
import { WorkspaceNotice } from "../../../../shared/record-table";
import { Pencil, UserRound } from "lucide-react";
import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";

import type { WorkflowPerson } from "../../../../crm/shared/workflows";
import { s, stack } from "../../../../shared/store-fields";
import { Facts } from "../../../../shared/Facts";

function ProfileInfo({
  person: p,
  en,
  onEdit,
}: {
  person: WorkflowPerson;
  en: boolean;
  onEdit: () => void;
}) {
  const text = p.profile?.[en ? "en" : "ru"];
  return (
    <div className={stack}>
      <Facts
        rows={[
          [en ? "Profile" : "Профиль", "@" + (p.slug || p.id)],
          [en ? "Internal name" : "Внутреннее название", p.adminTitle],
          [en ? "Position" : "Должность", text?.subtitle],
          [en ? "Description" : "Описание", text?.description],
          ["Email", p.email],
          [en ? "Phone" : "Телефон", p.phone],
        ]}
      />
      <button type="button" className={s.secondary + " w-fit"} onClick={onEdit}>
        <Pencil />
        {en ? "Edit employee" : "Изменить сотрудника"}
      </button>
    </div>
  );
}
const columns = "grid min-w-0 items-start gap-5 lg:grid-cols-2";

import { StoreChat } from "../../../../ecommerce/store/shared/StoreChat";
export function Component(props: IComponentProps) {
  const { en, data, id, navigate } = props;
  const person = id
    ? data.crm.people.find((person) => person.id === id)
    : data.crm.people[0];
  if (!person)
    return (
      <div
        data-module="rbac"
        data-model="subject"
        data-variant={variant}
        data-ds-block="rbac.subject.store-employee-overview"
      >
        <WorkspaceNotice
          icon={UserRound}
          role="alert"
          title={en ? "Employee not found." : "Сотрудник не найден."}
          action={{
            label: en ? "Employees" : "Сотрудники",
            onClick: () => navigate("employees"),
          }}
        />
      </div>
    );
  const tasks = data.crm.tasks.filter((task) => task.assignee === person.id);
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-variant={variant}
      data-ds-block="rbac.subject.store-employee-overview"
      data-id={person.id}
      className={columns}
    >
      <div className="grid min-w-0 gap-5">
        <section className={styles.panel + " grid min-w-0 gap-4"}>
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-muted font-medium text-muted-foreground">
              {person.photo ? (
                <img
                  alt=""
                  className="size-12 rounded-full object-cover"
                  src={person.photo}
                />
              ) : (
                person.initials
              )}
            </span>
            <div className="grid min-w-0 gap-1">
              <h2 className={styles.title + " [overflow-wrap:anywhere]"}>
                {person.name}
              </h2>
              <p className="text-sm text-muted-foreground">
                {profileType(person.kind, en)}
              </p>
            </div>
          </div>
          <ProfileInfo
            person={person}
            en={en}
            onEdit={() => navigate("employeeEdit", person.id)}
          />
        </section>
        {person.kind === "agent" && person.payoutWalletId && (
          <BillingModuleWallet
            variant="employee-payout"
            id={person.payoutWalletId}
            language={en ? "en" : "ru"}
            hasFundingBank={Boolean(
              data.assignments.work || data.hasUsdRevenueBank,
            )}
          />
        )}
        <CrmModuleTask
          variant="store-list"
          en={en}
          tasks={tasks}
          source="employee"
          onSelect={(id) => navigate("taskDetail", id)}
        />
      </div>
      <StoreChat
        key={person.id}
        kind="employee"
        recordId={person.id}
        name={person.name}
        data={data}
        en={en}
        update={props.update}
      />
    </div>
  );
}
