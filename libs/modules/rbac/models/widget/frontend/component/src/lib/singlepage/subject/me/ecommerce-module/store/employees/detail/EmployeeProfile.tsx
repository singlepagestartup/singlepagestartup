"use client";

import { variant as widgetVariant } from "./interface";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type {
  ICrmWorkspaceTask,
  IStoreEmployeeProfile,
  IModel as ISubject,
} from "@sps/rbac/models/subject/sdk/model";
import { Select } from "@sps/ui-adapter";
import { Button } from "@sps/shared-ui-shadcn";
import { Bot, ChevronRight, MessageSquare, UserRound } from "lucide-react";
import Link from "next/link";
import { memo, useRef, useState } from "react";
import {
  primaryClass,
  secondaryClass,
  storeList,
  TaskStatus,
} from "../../../../../../subject-me-crm-module-store-workspace/primitives";
import {
  hasStatus,
  taskHref,
} from "../../../../../../subject-me-crm-module-store-workspace/view-model";
import { StoreSectionStatus } from "../../StoreSectionStatus";
import {
  Component as Subject,
  SubjectProviderKey,
} from "@sps/rbac/models/subject/frontend/component";
import { useSearchParams } from "next/navigation";

interface IEmployeeProfileProps {
  actor: ISubject;
  canManageProviderKey: boolean;
  subjectId: string;
  storeId: string;
  storeSlug: string;
  language: string;
}

interface IEmployeeTaskProps {
  task: ICrmWorkspaceTask;
  href: string;
  language: string;
}

const EmployeeTask = memo(function EmployeeTask({
  task,
  href,
  language,
}: IEmployeeTaskProps) {
  const ru = language === "ru";
  return (
    <li
      data-module="crm"
      data-model="task"
      data-id={task.id}
      data-variant={widgetVariant}
    >
      <Link
        href={href}
        className={`${storeList.row} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto]`}
      >
        <div className="grid min-w-0 gap-1">
          <span className="wrap-anywhere font-semibold">{task.label}</span>
          <dl className="flex min-w-0 flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {task.customerName && (
              <div className="min-w-0">
                <dt className="sr-only">{ru ? "Клиент" : "Customer"}</dt>
                <dd className="flex min-w-0 items-center gap-1.5 wrap-anywhere">
                  <UserRound className="size-3.5 shrink-0" aria-hidden="true" />
                  {task.customerName}
                </dd>
              </div>
            )}
            {task.stageName && (
              <div className="flex min-w-0 flex-wrap gap-x-1.5">
                <dt>{ru ? "Этап" : "Stage"}</dt>
                <dd className="min-w-0 wrap-anywhere">{task.stageName}</dd>
              </div>
            )}
          </dl>
        </div>
        <div className="col-start-1 row-start-2 sm:col-start-auto sm:row-start-auto">
          <TaskStatus
            state={task.outcome === "completed" ? "completed" : task.status}
            language={language}
          />
        </div>
        <ChevronRight
          className={`${storeList.arrow} col-start-2 row-span-2 row-start-1 sm:col-auto sm:row-auto`}
          aria-hidden="true"
        />
      </Link>
    </li>
  );
});

function EmployeeTasks({
  actor,
  subjectId,
  storeId,
  storeSlug,
  language,
}: IEmployeeProfileProps) {
  const ru = language === "ru";
  const [cursors, setCursors] = useState<string[]>([]);
  const tasks = subjectApi.ecommerceModuleStoreFindByIdCrmModuleTaskFind({
    id: actor.id,
    ecommerceModuleStoreId: storeId,
    params: {
      assigneeId: subjectId,
      limit: 20,
      current: true,
      includeStageNames: true,
      cursor: cursors.at(-1),
    },
  });
  const denied = hasStatus(tasks.error, 401, 403);
  const data = denied ? undefined : tasks.data;

  return (
    <section className={storeList.panel} aria-labelledby="employee-tasks-title">
      <h2 id="employee-tasks-title" className="text-xl font-semibold">
        {ru ? "Текущие задачи" : "Current tasks"}
      </h2>
      {data ? (
        <>
          {data.items.length ? (
            <ul className="grid gap-2">
              {data.items.map((task) => (
                <EmployeeTask
                  key={task.id}
                  task={task}
                  href={taskHref(language, storeSlug, task.id)}
                  language={language}
                />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              {ru ? "Текущих задач нет." : "There are no current tasks."}
            </p>
          )}
          {(cursors.length > 0 || data.nextCursor) && (
            <div className="flex gap-2">
              <button
                type="button"
                className={secondaryClass}
                disabled={!cursors.length}
                onClick={() => setCursors((value) => value.slice(0, -1))}
              >
                {ru ? "Назад" : "Previous"}
              </button>
              <button
                type="button"
                className={secondaryClass}
                disabled={!data.nextCursor}
                onClick={() => {
                  const cursor = data.nextCursor;
                  if (cursor) setCursors((value) => [...value, cursor]);
                }}
              >
                {ru ? "Далее" : "Next"}
              </button>
            </div>
          )}
        </>
      ) : tasks.isPending ? (
        <p role="status">{ru ? "Загружаем задачи…" : "Loading tasks…"}</p>
      ) : (
        <div className="grid gap-2">
          <p role="alert">
            {ru ? "Задачи недоступны." : "Tasks are unavailable."}
          </p>
          {!denied && (
            <button
              type="button"
              className={`${secondaryClass} w-fit`}
              onClick={() => void tasks.refetch()}
            >
              {ru ? "Повторить" : "Retry"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

interface IEmployeePayoutProps extends Pick<
  IEmployeeProfileProps,
  "actor" | "subjectId" | "storeId" | "language"
> {
  payout: NonNullable<IStoreEmployeeProfile["workPayout"]>;
}

function EmployeePayout({
  actor,
  subjectId,
  storeId,
  language,
  payout,
}: IEmployeePayoutProps) {
  const ru = language === "ru";
  const { wallets, selectedWalletId } = payout;
  const [choice, setChoice] = useState("");
  const [error, setError] = useState(false);
  const workWallet =
    subjectApi.ecommerceModuleStoreFindByIdEmployeeFindByIdWorkWalletUpdate({});
  const current = wallets.find(({ id }) => id === selectedWalletId);
  const walletId =
    wallets.find(({ id }) => id === choice)?.id ??
    current?.id ??
    (wallets.length === 1 ? wallets[0].id : undefined);

  async function save() {
    setError(false);
    try {
      await workWallet.mutateAsync({
        id: actor.id,
        data: {
          storeId,
          subjectId,
          ...(walletId && { walletId }),
        },
      });
      setChoice("");
    } catch {
      setError(true);
    }
  }

  return (
    <section
      className={storeList.panel}
      aria-labelledby="employee-payout-title"
    >
      <h2 id="employee-payout-title" className="text-xl font-semibold">
        {ru ? "Выплаты исполнителю" : "Employee payouts"}
      </h2>
      <p className="text-sm text-muted-foreground">
        {payout.bankStoreId
          ? ru
            ? "Магазин оплачивает работу в USD. Выплаты поступают на счёт сотрудника."
            : "The store pays this employee in USD."
          : ru
            ? "Счёт сотрудника создан. Назначьте в магазине счёт для оплаты работы в USD. Банк подключится при первой выплате."
            : "The employee account is ready. Set up USD work funding for the store. The first payment will connect the account to the store’s bank."}
      </p>
      {wallets.length > 1 && (
        <label className="grid max-w-md gap-1 text-sm">
          {ru ? "Счёт сотрудника" : "Employee account"}
          <Select
            ui="shadcn"
            aria-label={ru ? "Счёт сотрудника" : "Employee account"}
            value={walletId ?? ""}
            disabled={workWallet.isPending}
            options={wallets.map(({ id, title }) => ({
              value: id,
              label: title,
            }))}
            placeholder={ru ? "Выберите счёт" : "Select an account"}
            onValueChange={(value) => {
              setChoice(value);
              setError(false);
            }}
          />
        </label>
      )}
      {current && (
        <p
          data-module="billing"
          data-model="wallet"
          data-id={current.id}
          data-variant={widgetVariant}
          className="text-sm"
          role="status"
        >
          {ru ? "Счёт для выплат" : "Payout account"} — {current.title}
        </p>
      )}
      {(!current || wallets.length > 1) && (
        <Button
          type="button"
          className="w-fit"
          disabled={
            workWallet.isPending ||
            Boolean(wallets.length && (!walletId || walletId === current?.id))
          }
          onClick={() => void save()}
        >
          {!wallets.length
            ? ru
              ? "Подключить счёт для выплат"
              : "Set up payout account"
            : ru
              ? "Сохранить счёт для выплат"
              : "Save payout account"}
        </Button>
      )}
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {ru
            ? "Не удалось сохранить счёт. Повторите попытку."
            : "Could not save the payout account. Try again."}
        </p>
      )}
    </section>
  );
}

export function EmployeeProfile(props: IEmployeeProfileProps) {
  const profile = subjectApi.ecommerceModuleStoreFindByIdEmployeeFindById({
    id: props.actor.id,
    ecommerceModuleStoreId: props.storeId,
    employeeSubjectId: props.subjectId,
  });
  return (
    <EmployeeProfileView
      actor={props.actor}
      subjectId={props.subjectId}
      storeId={props.storeId}
      storeSlug={props.storeSlug}
      language={props.language}
      canManageProviderKey={props.canManageProviderKey}
      profile={profile}
    />
  );
}

interface IEmployeeProfileViewProps extends IEmployeeProfileProps {
  profile: ReturnType<
    typeof subjectApi.ecommerceModuleStoreFindByIdEmployeeFindById
  >;
}

function EmployeeProfileView(props: IEmployeeProfileViewProps) {
  const { actor, subjectId, storeId, language, profile } = props;
  const ru = language === "ru";
  const chat =
    subjectApi.ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleChatOpen(
      {},
    );
  const thread =
    subjectApi.ecommerceModuleStoreFindByIdEmployeeFindByIdSocialModuleThreadCreate(
      {},
    );
  const [error, setError] = useState("");
  const searchParams = useSearchParams();
  const threadRequest = useRef<{ title: string; key: string } | null>(null);
  const unavailable = hasStatus(profile.error, 401, 403, 404, 422);
  const employee = unavailable ? undefined : profile.data;
  if (!employee) {
    return (
      <StoreSectionStatus
        language={language}
        deniedMessage={
          ru
            ? "Сотрудник недоступен в этом магазине."
            : "This employee is unavailable in this store."
        }
        session={{
          pending: profile.isPending,
          retry:
            profile.isError && !unavailable
              ? () => void profile.refetch()
              : undefined,
        }}
      />
    );
  }

  async function openChat() {
    setError("");
    try {
      await chat.mutateAsync({ id: actor.id, data: { storeId, subjectId } });
    } catch {
      setError(
        ru
          ? "Не удалось открыть чат. Повторите попытку."
          : "Could not open the chat. Try again.",
      );
    }
  }

  const training = employee.training;
  const employeePath = `/${language}/ecommerce/stores/${props.storeSlug}/employees/${subjectId}`;
  function getThreadHref(threadId: string) {
    const params = new URLSearchParams(searchParams?.toString());
    if (threadId === training?.threadId) params.delete("thread");
    else params.set("thread", threadId);
    const query = params.toString();
    const hash = typeof window === "undefined" ? "" : window.location.hash;
    return employeePath + (query ? "?" + query : "") + hash;
  }

  async function createThread(title: string) {
    if (threadRequest.current?.title !== title) {
      threadRequest.current = { title, key: crypto.randomUUID() };
    }
    const result = await thread.mutateAsync({
      id: actor.id,
      data: {
        storeId,
        subjectId,
        title,
        operationKey: threadRequest.current.key,
      },
    });
    if (result.kind !== "create-employee-thread") {
      throw new Error("Unexpected employee thread response");
    }
    threadRequest.current = null;
    return result.data.threadId;
  }

  const Icon = employee.kind === "ai" ? Bot : UserRound;
  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-id={employee.id}
      data-variant={widgetVariant}
      className="grid w-full min-w-0 gap-6"
    >
      <header className="flex min-w-0 items-center gap-4 rounded-2xl border border-l-4 border-border border-l-primary bg-card p-4 sm:p-5">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <Icon aria-hidden="true" className="size-6" />
        </span>
        <div className="grid min-w-0 gap-1">
          <p className="text-sm font-medium text-muted-foreground">
            {employee.kind === "ai"
              ? ru
                ? "ИИ-сотрудник"
                : "AI employee"
              : ru
                ? "Сотрудник магазина"
                : "Store employee"}
          </p>
          <h1 className="min-w-0 wrap-anywhere text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">
            {employee.name}
          </h1>
        </div>
      </header>
      {employee.kind === "ai" && props.canManageProviderKey && (
        <SubjectProviderKey
          key={actor.id + ":" + storeId + ":" + subjectId}
          actorId={actor.id}
          subjectId={subjectId}
          storeId={storeId}
          language={language}
        />
      )}
      {employee.workPayout && (
        <EmployeePayout {...props} payout={employee.workPayout} />
      )}
      {employee.canTrain && (
        <section
          className={storeList.panel}
          aria-labelledby="employee-chat-title"
        >
          <h2 id="employee-chat-title" className="text-xl font-semibold">
            {ru ? "Служебный чат" : "Staff chat"}
          </h2>
          {training ? (
            <Subject
              key={training.chatId}
              isServer={false}
              variant="social-module-profile-chat-overview-default"
              data={actor}
              language={language}
              socialModuleProfile={training.actorProfile}
              socialModuleChatId={training.chatId}
              socialModuleThreadId={
                searchParams?.get("thread") ?? training.threadId
              }
              socialModuleEmployeeProfileId={training.profileId}
              defaultThreadId={training.threadId}
              threadListLimit={training.threads?.length}
              getThreadHref={getThreadHref}
              onCreateThread={createThread}
              isCreatingThread={thread.isPending}
            />
          ) : (
            <div className="grid justify-items-start gap-2">
              <button
                type="button"
                className={primaryClass}
                disabled={chat.isPending}
                onClick={() => void openChat()}
              >
                <MessageSquare aria-hidden="true" className="size-4" />
                {ru ? "Подключить служебный чат" : "Set up staff chat"}
              </button>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
            </div>
          )}
        </section>
      )}
      <EmployeeTasks {...props} />
    </div>
  );
}
