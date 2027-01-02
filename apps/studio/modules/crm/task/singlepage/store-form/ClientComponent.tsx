"use client";

import { variant, type IComponentProps } from "./interface";
import { useState } from "react";
import { Paperclip } from "lucide-react";
import {
  s,
  stack,
  split,
  Text,
  Actions,
  Panel,
  Remove,
  Choice,
  Relations,
  uid,
} from "../../../../shared/store-fields";
import { statusLabel } from "../../../../ecommerce/store/shared/order";
import { snapshot } from "../../../../ecommerce/store/shared/fixture";
import { replaceRecord } from "../../../../ecommerce/store/shared/catalog";
import {
  taskStateLabels,
  taskStateLabelsEn,
  type WorkflowTask,
} from "../../../../crm/shared/workflows";
const local = (date?: string) =>
  date
    ? new Date(Date.parse(date) + 3 * 60 * 60 * 1000).toISOString().slice(0, 16)
    : "";
export function Component({
  data,
  en,
  update,
  navigate,
  original,
  onSaved,
}: IComponentProps) {
  const { crm } = data;
  const orders = data.orders;
  const [source, setSource] = useState(
    original?.source ?? (original?.order ? "order" : "direct"),
  );
  const [orderId, setOrder] = useState(original?.order?.id ?? "");
  const [productId, setProduct] = useState(original?.productId ?? "");
  const [title, setTitle] = useState(original?.label ?? "");
  const [description, setDescription] = useState(original?.description ?? "");
  const [terms, setTerms] = useState(original?.terms ?? "");
  const [customer, setCustomer] = useState(original?.customer ?? "");
  const [flow, setFlow] = useState(
    original?.workflowId ?? crm.workflows[0]?.id ?? "",
  );
  const workflow = crm.workflows.find((x) => x.id === flow);
  const stages =
    workflow?.stages.filter((x) => !x.archived || x.id === original?.stageId) ??
    [];
  const [step, setStep] = useState(original?.stageId ?? "");
  const stage = stages.find((x) => x.id === step) ?? stages[0];
  const [assignee, assign] = useState(original?.assignee ?? "");
  const person = assignee || stage?.assignee || crm.people[0]?.id || "";
  const [participants, setParticipants] = useState(
    original?.participants ?? original?.assignmentCandidateIds ?? [],
  );
  const [related, setRelated] = useState(original?.relatedIds ?? []);
  const [state, status] = useState<WorkflowTask["state"]>(
    original?.state ?? "active",
  );
  const [waiting, wait] = useState(original?.waitingFor ?? "");
  const [due, deadline] = useState(local(original?.dueAt));
  const [files, attach] = useState<NonNullable<WorkflowTask["files"]>>(
    original?.files ?? [],
  );
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [thread, rename] = useState(original?.thread?.title ?? "");
  const products = data.products.filter(
    (x) => source !== "add" || (x.kind === "service" && !x.service),
  );
  const selected = products.find((x) => x.id === productId);
  const order = orders.find((o) => o.id === orderId);
  const people = crm.people.map((p) => [p.id, p.name] as const);
  const cancel = () =>
    navigate(original ? "taskDetail" : "tasks", original?.id);
  function pickFlow(id: string) {
    setFlow(id);
    setStep("");
    assign("");
  }
  return (
    <form
      data-module="crm"
      data-model="task"
      data-variant={variant}
      data-ds-block="crm.task.store-form"
      data-id={original?.id}
      className={stack}
      onSubmit={(event) => {
        event.preventDefault();
        if (!workflow || !stage)
          return setError(
            en
              ? "Create a funnel with a stage first."
              : "Добавьте воронку с этапом.",
          );
        if (!title.trim() || !person)
          return setError(
            en
              ? "Enter a title and choose an assignee."
              : "Введите название и выберите исполнителя.",
          );
        if (
          (source === "order" && !order) ||
          (["ask", "add"].includes(source) && !selected)
        )
          return setError(
            en
              ? "Select the linked order or offer."
              : "Выберите связанный заказ или предложение.",
          );
        const now = new Date().toISOString();
        const id = original?.id ?? "CRM-" + (crm.tasks.length + 130);
        const newOrder =
          source === "add" &&
          selected &&
          (!original?.order || original.productId !== productId)
            ? {
                id: "ЗК-" + (520 + orders.length),
                title: selected.title,
                state: statusLabel("new", en),
              }
            : undefined;
        const members = [...new Set([person, ...participants])];
        const task: WorkflowTask = {
          ...original,
          id,
          source,
          label: title.trim(),
          description,
          terms,
          shopId: data.company.id,
          workflowId: workflow.id,
          stageId: stage.id,
          state,
          customer:
            source === "order" ? order!.customer : customer.trim() || "Alex",
          revision: (original?.revision ?? 0) + 1,
          waitingFor: state === "waiting" ? waiting : undefined,
          dueAt: due ? new Date(due + "+03:00").toISOString() : undefined,
          updatedAt: now,
          assignee: person,
          participants: members,
          assignmentCandidateIds: members,
          relatedIds: related,
          files,
          order:
            source === "order"
              ? order && {
                  id: order.id,
                  title: order.title,
                  state: statusLabel(order.state, en),
                }
              : source === "add"
                ? (newOrder ?? original?.order)
                : undefined,
          productId: selected?.id,
          history: [
            ...(original?.history ?? []),
            {
              id: uid(),
              stageId: stage.id,
              actor: "Alex",
              at: now,
              reason: original
                ? en
                  ? "Task updated"
                  : "Задача изменена"
                : en
                  ? "Task created"
                  : "Задача создана",
            },
          ],
          assignments: [
            ...(original?.assignments ?? []),
            ...(person !== original?.assignee
              ? [
                  {
                    id: uid(),
                    assignee: person,
                    reason: en ? "Assigned" : "Назначен исполнитель",
                    at: now,
                  },
                ]
              : []),
          ],
          costs: original?.costs ?? [],
          thread: {
            id: original?.thread?.id ?? uid(),
            title: thread.trim() || title.trim(),
            latestMessage: original?.thread?.latestMessage ?? "",
          },
        };
        update({
          crm: { ...crm, tasks: replaceRecord(crm.tasks, task) },
          ...(newOrder &&
            selected && {
              orders: [
                {
                  ...newOrder,
                  state: "new" as const,
                  customer: task.customer,
                  workflowId: workflow.id,
                  date: now,
                  items: [snapshot(selected)],
                },
                ...orders,
              ],
            }),
        });
        onSaved(task);
      }}
    >
      <h2 className={s.title}>
        {original
          ? en
            ? "Edit task"
            : "Изменить задачу"
          : en
            ? "New task"
            : "Новая задача"}
      </h2>
      <div className={split}>
        <div className={stack}>
          <Panel title={en ? "Task details" : "Данные задачи"}>
            <Text
              label={en ? "Task title" : "Название задачи"}
              value={title}
              onChange={setTitle}
            />
            <Text
              label={en ? "Description" : "Описание"}
              area
              value={description}
              onChange={setDescription}
            />
            <Choice
              search
              en={en}
              label={en ? "Task source" : "Основание задачи"}
              options={[
                ["direct", en ? "Independent task" : "Самостоятельная задача"],
                ["order", en ? "Existing order" : "Существующий заказ"],
                ["ask", en ? "Consultation" : "Консультация"],
                ["add", en ? "Service order" : "Заказ услуги"],
              ]}
              value={source}
              onChange={(next) => {
                if (next !== source) {
                  setSource(next);
                  setOrder("");
                  setProduct("");
                }
              }}
            />
            {source === "order" ? (
              <Choice
                search
                en={en}
                label={en ? "Order" : "Заказ"}
                options={orders.map((o) => [
                  o.id,
                  "№" + o.id + " · " + o.title + " · " + o.customer,
                ])}
                value={orderId}
                onChange={(v) => {
                  setOrder(v);
                  const o = orders.find((x) => x.id === v);
                  if (o) pickFlow(o.workflowId);
                }}
              />
            ) : (
              <>
                <Text
                  label={en ? "Customer" : "Клиент"}
                  value={customer}
                  placeholder="Alex"
                  onChange={setCustomer}
                />
                <Choice
                  search
                  en={en}
                  label={en ? "Offer" : "Предложение"}
                  options={[
                    ["", en ? "None" : "Без предложения"],
                    ...products.map((p) => [p.id, p.title] as const),
                  ]}
                  value={productId}
                  onChange={(v) => {
                    setProduct(v);
                    const id = products.find((x) => x.id === v)?.funnelIds[0];
                    if (id) pickFlow(id);
                  }}
                />
              </>
            )}
          </Panel>
          <Panel title={en ? "Materials and links" : "Материалы и связи"}>
            <Text
              label={en ? "Terms" : "Условия"}
              value={terms}
              onChange={setTerms}
            />
            <Relations
              en={en}
              label={en ? "Related tasks" : "Связанные задачи"}
              value={related}
              onChange={setRelated}
              options={crm.tasks
                .filter((t) => t.id !== original?.id)
                .map((t) => [t.id, t.id + " · " + t.label])}
            />
            {files.map((f, i) => (
              <div key={i} className="flex items-center justify-between gap-2">
                <a
                  className="break-all underline"
                  href={f.url}
                  download={f.name}
                >
                  {f.name}
                </a>
                <Remove
                  en={en}
                  click={() => attach(files.filter((_, k) => k !== i))}
                />
              </div>
            ))}
            <label
              className={
                s.secondary + " relative overflow-hidden focus-within:ring-2"
              }
            >
              <Paperclip />
              {en ? "Attach files" : "Прикрепить файлы"}
              <input
                type="file"
                multiple
                className="absolute inset-0 size-full cursor-pointer opacity-0"
                disabled={loading}
                onChange={async (e) => {
                  const list = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  setLoading(true);
                  try {
                    const next = await Promise.all(
                      list.map(
                        (file) =>
                          new Promise<{ name: string; url: string }>(
                            (ok, fail) => {
                              const reader = new FileReader();
                              reader.onload = () =>
                                ok({
                                  name: file.name,
                                  url: String(reader.result),
                                });
                              reader.onerror = fail;
                              reader.readAsDataURL(file);
                            },
                          ),
                      ),
                    );
                    attach((old) => [...old, ...next]);
                  } catch {
                    setError(
                      en
                        ? "Could not read the file."
                        : "Не удалось прочитать файл.",
                    );
                  } finally {
                    setLoading(false);
                  }
                }}
              />
            </label>
          </Panel>
        </div>
        <div className={stack}>
          <Panel title={en ? "Workflow" : "Ход работы"}>
            <Choice
              en={en}
              search
              label={en ? "Funnel" : "Воронка"}
              options={crm.workflows.map((w) => [w.id, w.title])}
              value={flow}
              onChange={pickFlow}
            />
            <Choice
              en={en}
              search
              label={en ? "Stage" : "Этап"}
              options={stages.map((x) => [x.id, x.title])}
              value={stage?.id ?? ""}
              onChange={(v) => {
                setStep(v);
                assign("");
              }}
            />
            <Choice
              label={en ? "Status" : "Статус"}
              value={state}
              options={Object.entries(en ? taskStateLabelsEn : taskStateLabels)}
              onChange={(v) => status(v as WorkflowTask["state"])}
            />
            {state === "waiting" && (
              <Text
                label={en ? "Waiting for" : "Ожидаем"}
                value={waiting}
                onChange={wait}
              />
            )}
            <Text
              label={en ? "Due date (MSK)" : "Срок (МСК)"}
              type="datetime-local"
              value={due}
              onChange={deadline}
            />
          </Panel>
          <Panel title={en ? "People and chat" : "Участники и чат"}>
            <Choice
              search
              en={en}
              label={en ? "Assignee" : "Исполнитель"}
              value={person}
              onChange={assign}
              options={people}
            />
            <Relations
              en={en}
              label={en ? "Task chat participants" : "Участники чата задачи"}
              value={participants}
              options={people}
              onChange={setParticipants}
            />
            <Text
              label={en ? "Chat title" : "Название чата"}
              value={thread}
              onChange={rename}
              placeholder={title}
            />
          </Panel>
        </div>
      </div>
      <Actions
        label={en ? "Save task" : "Сохранить задачу"}
        en={en}
        onCancel={cancel}
        error={error}
        disabled={!title.trim() || loading}
      />
    </form>
  );
}
