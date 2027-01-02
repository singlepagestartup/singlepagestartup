"use client";

import { variant, type IComponentProps } from "./interface";
import { useState } from "react";
import type { WorkflowPerson } from "../../../../crm/shared/workflows";
import { MetadataEditor } from "../../../../shared/metadata-editor";
import {
  s,
  stack,
  pair,
  split,
  Choice,
  Panel,
  Actions,
  Photos,
  Locales,
  Text,
  slugify,
  uid,
} from "../../../../shared/store-fields";
import { replaceRecord } from "../../../../ecommerce/store/shared/catalog";

export function Component({
  en,
  original,
  data,
  navigate,
  update,
}: IComponentProps) {
  const lang = en ? "en" : "ru";
  const [locale, setLocale] = useState(lang);
  const [person, set] = useState<WorkflowPerson>(() =>
    original
      ? {
          ...original,
          profile: original.profile ?? { [lang]: { title: original.name } },
          slug: original.slug ?? original.id,
        }
      : { id: uid(), kind: "human", name: "", initials: "" },
  );
  const [valid, validate] = useState(true);
  const [error, setError] = useState("");
  const profile = person.profile?.[locale] ?? {};
  const name =
    person.profile?.[lang]?.title?.trim() ||
    person.profile?.[en ? "ru" : "en"]?.title?.trim() ||
    "";
  function patch(p: Partial<WorkflowPerson>) {
    set({ ...person, ...p });
    setError("");
  }
  function edit(k: string, v: string) {
    patch({ profile: { ...person.profile, [locale]: { ...profile, [k]: v } } });
  }
  return (
    <form
      data-module="rbac"
      data-model="subject"
      data-variant={variant}
      data-ds-block="rbac.subject.store-employee-form"
      data-id={original?.id}
      className={stack}
      onSubmit={(e) => {
        e.preventDefault();
        const slug = person.slug?.trim() || slugify(name);
        if (
          !slug ||
          /[\s/?#\\]/.test(slug) ||
          data.crm.people.some(
            (p) =>
              p.id !== person.id &&
              ((p.slug ?? p.id).toLowerCase() === slug.toLowerCase() ||
                p.name.toLowerCase() === name.toLowerCase()),
          )
        )
          return setError(
            en
              ? "Use a unique employee name and profile slug."
              : "Проверьте имя и уникальность адреса профиля.",
          );
        const record = {
          ...person,
          payoutWalletId:
            person.payoutWalletId ??
            (person.kind === "agent" ? uid() : undefined),
          name,
          slug,
          adminTitle: person.adminTitle || name,
          initials: name
            .split(/\s+/)
            .slice(0, 2)
            .map((x) => x[0])
            .join("")
            .toUpperCase(),
        };
        update({
          crm: { ...data.crm, people: replaceRecord(data.crm.people, record) },
        });
        navigate("employeeDetail", person.id);
      }}
    >
      <h2 className={s.title}>
        {original
          ? en
            ? "Edit employee"
            : "Изменить сотрудника"
          : en
            ? "New employee"
            : "Новый сотрудник"}
      </h2>
      <div className={split}>
        <div className={stack}>
          <Panel
            title={en ? "Profile" : "Профиль"}
            action={<Locales locale={locale} set={setLocale} />}
          >
            <Text
              label={en ? "Employee name" : "Имя сотрудника"}
              value={profile.title ?? ""}
              onChange={(v) => edit("title", v)}
            />
            <Text
              label={en ? "Position or subtitle" : "Должность или подзаголовок"}
              value={profile.subtitle ?? ""}
              onChange={(v) => edit("subtitle", v)}
            />
            <Text
              area
              label={en ? "Description" : "Описание"}
              value={profile.description ?? ""}
              onChange={(v) => edit("description", v)}
            />
            <div className={pair}>
              <Text
                type="email"
                label={en ? "Email" : "Электронная почта"}
                value={person.email ?? ""}
                onChange={(email) => patch({ email })}
              />
              <Text
                type="tel"
                label={en ? "Phone" : "Телефон"}
                value={person.phone ?? ""}
                onChange={(phone) => patch({ phone })}
              />
            </div>
          </Panel>
          <Panel title={en ? "Profile metadata" : "Метаданные профиля"}>
            <MetadataEditor
              language={lang}
              value={person.metadata ?? {}}
              onChange={(metadata) => patch({ metadata })}
              onValidityChange={validate}
            />
          </Panel>
        </div>
        <div className={stack}>
          <Panel title={en ? "Photo" : "Фотография"}>
            <Photos
              en={en}
              single
              value={person.photo ? [person.photo] : []}
              onChange={([photo]) => patch({ photo })}
            />
          </Panel>
          <Panel title={en ? "Account details" : "Данные аккаунта"}>
            <Choice
              label={en ? "Profile variant" : "Вариант профиля"}
              options={[
                ["human", en ? "Person" : "Человек"],
                ["agent", en ? "AI employee" : "ИИ-сотрудник"],
              ]}
              value={person.kind}
              onChange={(v) => patch({ kind: v as WorkflowPerson["kind"] })}
            />
            <Text
              label={en ? "Internal name" : "Внутреннее название"}
              value={person.adminTitle ?? ""}
              placeholder={name}
              onChange={(adminTitle) => patch({ adminTitle })}
            />
            <Text
              label={en ? "Profile slug" : "Адрес профиля"}
              placeholder={slugify(name)}
              value={person.slug ?? ""}
              onChange={(slug) => patch({ slug })}
            />
            {person.kind === "agent" && !person.payoutWalletId && (
              <p className="text-sm text-muted-foreground">
                {en
                  ? "Saving this employee opens a separate multicurrency account for payouts."
                  : "При сохранении сотруднику откроется отдельный мультивалютный счёт для выплат."}
              </p>
            )}
          </Panel>
        </div>
      </div>
      <Actions
        en={en}
        label={
          original
            ? en
              ? "Save changes"
              : "Сохранить изменения"
            : en
              ? "Create employee"
              : "Создать сотрудника"
        }
        onCancel={() =>
          navigate(original ? "employeeDetail" : "employees", original?.id)
        }
        error={error}
        disabled={!name || !valid}
      />
    </form>
  );
}
