"use client";
import { WorkspaceNotice } from "../../../../shared/record-table";
import { useState } from "react";
import {
  Inbox,
  MessageCircle,
  Archive,
  Bot,
  Package,
  Pencil,
  Paperclip,
  ArrowUpRight,
} from "lucide-react";
import { TaskStatus, DueDate } from "../../../shared/workflow-ui";
import { timestampLabel, chatMembers } from "../../../shared/workflows";
import { Component as SocialModuleWidget } from "../../../../social/widget";

import { settingsFormStyles as s } from "@sps/shared-ui-shadcn/form/styles";
import type { IComponentProps } from "./interface";
const stageIndicators = {
  current: {
    label: "Текущий этап",
    english: "Current stage",
    color: "bg-primary",
  },
  visited: {
    label: "Задача была на этапе",
    english: "Visited",
    color: "bg-primary/65",
  },
  unvisited: {
    label: "Задача не была на этапе",
    english: "Not visited",
    color: "bg-muted-foreground/20",
  },
  completed: {
    label: "Завершена на этом этапе",
    english: "Completed here",
    color: "bg-emerald-600",
  },
  closed: {
    label: "Закрыта на этом этапе",
    english: "Closed here",
    color: "bg-muted-foreground",
  },
};

function StageProgress({
  task,
  workflow,
  en,
}: Pick<IComponentProps, "task" | "workflow"> & { en: boolean }) {
  const [hovered, setHovered] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const visited = new Set(task.history.map(({ stageId }) => stageId));
  const current = workflow.stages.find(({ id }) => id === task.stageId);
  const stages = workflow.stages
    .filter(
      ({ archived, id }) => !archived || visited.has(id) || id === task.stageId,
    )
    .map((stage, index) => {
      let state: keyof typeof stageIndicators = visited.has(stage.id)
        ? "visited"
        : "unvisited";
      if (stage.id === task.stageId) {
        state = "current";
        if (task.state === "completed" || task.state === "closed") {
          state = task.state;
        }
      }
      return {
        ...stage,
        state,
        position: index + 1,
        indicator: {
          ...stageIndicators[state],
          label: en
            ? stageIndicators[state].english
            : stageIndicators[state].label,
        },
      };
    });
  const shown =
    stages.find(({ id }) => id === (hovered ?? focused ?? selected)) ??
    stages.find(({ id }) => id === current?.id);

  return (
    <div className="grid min-w-0 gap-1 border-t border-border/70 pt-3">
      {stages.length > 0 && (
        <ol
          aria-label={en ? "Funnel stages" : "Этапы воронки"}
          className="flex min-w-0 gap-1.5 overflow-x-auto px-0.5 py-0.5"
        >
          {stages.map((stage) => (
            <li className="min-w-6 flex-1" key={stage.id}>
              <button
                type="button"
                aria-label={`${stage.title} · ${stage.indicator.label}`}
                aria-current={stage.id === current?.id ? "step" : undefined}
                className="flex h-7 w-full items-center rounded-md hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                onFocus={() => setFocused(stage.id)}
                onBlur={() => setFocused(undefined)}
                onMouseEnter={() => setHovered(stage.id)}
                onMouseLeave={() => setHovered(undefined)}
                onClick={() => setSelected(stage.id)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setHovered(undefined);
                    setSelected(undefined);
                    setFocused(undefined);
                  }
                }}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-full rounded-full ${stage.indicator.color}`}
                />
              </button>
            </li>
          ))}
        </ol>
      )}
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        {shown ? (
          <>
            <span className="text-muted-foreground">
              {en ? "Stage" : "Этап"} {shown.position} {en ? "of" : "из"}{" "}
              {stages.length} ·
            </span>
            <span className="font-semibold">{shown.title}</span>
            {shown.state !== "current" && (
              <span className="text-xs text-muted-foreground">
                {shown.indicator.label}
              </span>
            )}
          </>
        ) : (
          <span className="text-muted-foreground">
            {en ? "Stage unavailable" : "Этап недоступен"}
          </span>
        )}
        {shown?.archived && (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Archive aria-hidden="true" className="size-3.5" />{" "}
            {en ? "Archived" : "Архивный этап"}
          </span>
        )}
      </p>
    </div>
  );
}

function Conversation({
  task,
  people,
  onMessage,
  language = "ru",
}: IComponentProps) {
  const en = language === "en";
  const [local, set] = useState<NonNullable<typeof task.messages>>([]);
  const title = task.thread?.title ?? task.label;
  const id = task.thread?.id ?? task.id;
  const first = task.thread?.latestMessage;
  const members = chatMembers(task, people);
  const messages = task.messages ?? local;
  return (
    <SocialModuleWidget
      variant="chat-overview-default"
      embedded
      language={language}
      chat={{
        id,
        name: title,
        description: task.id,
        unread: 0,
        icon: "design",
        memberIds: members.map((p) => p.id),
      }}
      conversation={{
        participants: members.map((p) => ({
          id: p.id,
          name: p.name,
          agent: p.kind === "agent",
          active: p.id === task.assignee,
        })),
        thread: {
          id,
          title,
          excerpt: first ?? "",
          date: timestampLabel(task.updatedAt, false, en),
          unread: 0,
        },
        messages: [
          ...(first
            ? [
                {
                  id: id + "-customer",
                  body: first,
                  author: task.customer,
                  role: en ? "Customer" : "Клиент",
                  time: timestampLabel(
                    task.thread?.sentAt ?? task.updatedAt,
                    false,
                    en,
                  ),
                  side: "incoming" as const,
                },
              ]
            : []),
          ...messages.map((m) => ({
            ...m,
            author: "Alex",
            role: en ? "You" : "Вы",
            side: "outgoing" as const,
          })),
        ],
        onSend: (body, attachments, discussion, modelName) => {
          const entry = {
            id: crypto.randomUUID(),
            discussion,
            modelName,
            body,
            attachments,
            time: timestampLabel(new Date().toISOString(), false, en),
          };
          if (onMessage) onMessage(entry);
          else set((old) => [...old, entry]);
        },
      }}
    />
  );
}

export function Component(props: IComponentProps) {
  const {
    task,
    people,
    workflow,
    onOrder,
    onEdit,
    onRelated,
    onEmployee,
    onAssign,
    audience = "manager",
    canReadConversation = true,
    language = "ru",
  } = props;
  const en = language === "en";
  const manager = audience === "manager";
  const [tab, select] = useState("chat");
  const members = chatMembers(task, people);
  const feed = [
    ...task.history.map((h) => ({
      ...h,
      text: h.actor + " · " + h.reason,
      detail: h.evidence,
    })),
    ...task.assignments.map((a) => ({
      ...a,
      text: a.reason,
      detail: people.find((p) => p.id === a.assignee)?.name,
    })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const tabs = [
    ["chat", en ? "Chat" : "Переписка"],
    ["history", en ? "Activity" : "История"],
    ["costs", en ? "Costs" : "Расходы"],
  ];
  const panel = s.panel + " grid gap-4 content-start";
  return (
    <article
      data-ds-block="crm.task.task-detail"
      data-ds-layer="singlepage"
      data-module="crm"
      data-model="task"
      data-variant="task-detail"
      className="grid min-w-0 gap-5 text-foreground [overflow-wrap:anywhere]"
    >
      <header className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span className="rounded-lg bg-muted px-2 py-1 font-medium text-foreground">
              {task.id}
            </span>
            {workflow.title}
            <TaskStatus en={en} state={task.state} />
          </div>
          {manager && onEdit && (
            <button type="button" className={s.primary} onClick={onEdit}>
              <Pencil />
              {en ? "Edit task" : "Изменить задачу"}
            </button>
          )}
        </div>
        <h2 className="text-2xl font-semibold tracking-tight">{task.label}</h2>
        {task.description && (
          <p className="max-w-3xl whitespace-pre-line leading-6 text-muted-foreground">
            {task.description}
          </p>
        )}
        {manager && <StageProgress en={en} task={task} workflow={workflow} />}
      </header>
      <div
        className={
          manager
            ? "grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(20rem,1fr)]"
            : "grid gap-5"
        }
      >
        {manager && (
          <section className="grid min-w-0 overflow-hidden rounded-2xl border border-border bg-card">
            <div
              role="group"
              aria-label={en ? "Task activity" : "Активность задачи"}
              className="flex flex-wrap gap-1 border-b border-border p-3"
            >
              {tabs.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className="min-h-10 cursor-pointer rounded-xl px-3 text-sm font-medium text-muted-foreground hover:bg-muted aria-pressed:bg-muted aria-pressed:text-foreground"
                  aria-pressed={tab === key}
                  onClick={() => select(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="min-w-0" hidden={tab !== "chat"}>
              {canReadConversation ? (
                <Conversation {...props} />
              ) : (
                <WorkspaceNotice
                  embedded
                  icon={MessageCircle}
                  title={en ? "Chat unavailable." : "Переписка недоступна."}
                />
              )}
            </div>
            {tab !== "chat" && (
              <ul className="divide-y divide-border px-5">
                {(tab === "costs"
                  ? task.costs.map((c) => ({
                      id: c.id,
                      at: c.at,
                      text: c.title + " · " + c.amount,
                      detail: [c.status, c.transfer]
                        .filter(Boolean)
                        .join(" · "),
                    }))
                  : feed
                ).map((row) => (
                  <li key={row.id} className="grid gap-1 py-4 text-sm">
                    <time className="text-xs text-muted-foreground">
                      {timestampLabel(row.at, true, en)}
                    </time>
                    <strong>{row.text}</strong>
                    {row.detail && (
                      <span className="text-muted-foreground">
                        {row.detail}
                      </span>
                    )}
                  </li>
                ))}
                {!(tab === "costs" ? task.costs : feed).length && (
                  <li>
                    <WorkspaceNotice
                      embedded
                      icon={Inbox}
                      title={en ? "No entries yet" : "Записей пока нет"}
                    />
                  </li>
                )}
              </ul>
            )}
          </section>
        )}
        <div className="grid min-w-0 gap-5">
          <section className={panel}>
            <h3 className="text-lg font-semibold">
              {en ? "Task details" : "Данные задачи"}
            </h3>
            <dl className="grid grid-cols-[auto_1fr] items-start gap-3 text-sm [&_dt]:text-muted-foreground [&_dd]:text-right [&_dd]:font-medium">
              {manager && (
                <>
                  <dt>{en ? "Customer" : "Клиент"}</dt>
                  <dd>{task.customer}</dd>
                </>
              )}
              <dt>{en ? "Due date" : "Срок"}</dt>
              <dd>
                {task.dueAt ? <DueDate en={en} value={task.dueAt} /> : "—"}
              </dd>
              {task.waitingFor && (
                <>
                  <dt>{en ? "Waiting for" : "Ожидаем"}</dt>
                  <dd>{task.waitingFor}</dd>
                </>
              )}
              <dt>{en ? "Updated" : "Обновлено"}</dt>
              <dd>{timestampLabel(task.updatedAt, false, en)}</dd>
            </dl>
            {manager && (
              <>
                {members.length > 0 && (
                  <fieldset className="grid min-w-0 gap-2 border-t border-border pt-3">
                    <legend className="pe-2 text-sm font-semibold">
                      {en ? "Active responder" : "Сейчас отвечает"}
                    </legend>
                    {members.map((p) => {
                      const current = p.id === task.assignee;
                      return (
                        <div
                          key={p.id}
                          className={
                            "flex items-center rounded-xl border " +
                            (current
                              ? "border-primary bg-primary/10"
                              : "border-border")
                          }
                        >
                          <label className="flex min-h-14 min-w-0 flex-1 items-center gap-2 p-2 text-sm has-enabled:cursor-pointer">
                            <input
                              type="radio"
                              disabled={
                                !onAssign ||
                                task.state === "completed" ||
                                task.state === "closed"
                              }
                              name={"responder-" + task.id}
                              aria-label={p.name}
                              checked={current}
                              onChange={() => onAssign?.(p.id)}
                              className="size-4 shrink-0 accent-primary"
                            />
                            <span
                              className={
                                "grid size-8 shrink-0 place-items-center rounded-full text-xs font-medium " +
                                (p.kind === "agent"
                                  ? "bg-primary text-primary-foreground"
                                  : "bg-muted")
                              }
                            >
                              {p.kind === "agent" ? (
                                <Bot size={16} />
                              ) : (
                                p.initials
                              )}
                            </span>
                            <span className="min-w-0 [overflow-wrap:anywhere]">
                              {p.name}
                              <span className="block text-xs text-muted-foreground">
                                {p.kind === "agent"
                                  ? en
                                    ? "AI agent"
                                    : "ИИ-агент"
                                  : en
                                    ? "Employee"
                                    : "Сотрудник"}
                                {current &&
                                  (en ? " · Responding" : " · Отвечает")}
                              </span>
                            </span>
                          </label>
                          {onEmployee && (
                            <button
                              type="button"
                              className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-muted"
                              aria-label={
                                (en ? "Open profile of " : "Открыть профиль ") +
                                p.name
                              }
                              onClick={() => onEmployee(p.id)}
                            >
                              <ArrowUpRight size={16} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </fieldset>
                )}
              </>
            )}
          </section>
          {task.order && (
            <button
              type="button"
              disabled={!onOrder}
              onClick={onOrder}
              className={
                panel +
                " text-start enabled:cursor-pointer enabled:hover:border-muted-foreground"
              }
            >
              <span className="flex items-center gap-2 font-semibold">
                <Package size={18} />
                {en ? "Order" : "Заказ"} №{task.order.id}
                {onOrder && <ArrowUpRight size={16} className="ms-auto" />}
              </span>
              <span className="text-sm">
                {task.order.title} · {task.order.state}
              </span>
            </button>
          )}
          {task.result ||
          task.terms ||
          task.files?.length ||
          task.relatedIds?.length ? (
            <section className={panel}>
              <h3 className="font-semibold">
                {en ? "Materials and result" : "Материалы и результат"}
              </h3>
              {task.terms && (
                <p className="text-sm leading-6 text-muted-foreground">
                  {task.terms}
                </p>
              )}
              {task.result && (
                <p className="text-sm font-medium">
                  {task.result.title} · {task.result.version} ·{" "}
                  {task.result.status}
                </p>
              )}
              {task.files?.map((file, i) => (
                <a
                  key={i}
                  href={file.url}
                  download={file.name}
                  className="flex items-center gap-2 text-sm underline"
                >
                  <Paperclip size={16} />
                  {file.name}
                </a>
              ))}
              {manager &&
                task.relatedIds?.map((id) => (
                  <button
                    type="button"
                    key={id}
                    onClick={() => onRelated?.(id)}
                    className={s.plain}
                  >
                    {id}
                    <ArrowUpRight />
                  </button>
                ))}
            </section>
          ) : null}
        </div>
      </div>
    </article>
  );
}
