"use client";

import { useCallback, useRef, useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ClipboardList,
  MessageCircle,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@sps/shared-ui-shadcn";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import type { TAgentServicesCommand } from "@sps/rbac/models/subject/sdk/model";
import { Catalog, localizedText } from "./Catalog";
import { Conversations } from "./Conversations";
import { ConsultantThread } from "./Thread";
import type {
  IConsultantMenuProps,
  IConsultantThreadProps,
  TServiceIntent,
} from "./interface";

type TAuthenticationMode =
  "authentication" | "registration" | "forgot-password";

export function ConsultantMenu({
  language,
  subject,
  screen,
  onScreenChange,
  catalog,
  catalogPending,
  retryCatalog,
  conversations,
  conversationsPending,
  retryConversations,
}: IConsultantMenuProps) {
  const ru = language === "ru";
  const pathname = usePathname();
  const { mutateAsync } = subjectApi.changeAgentServices();
  const [mode, setMode] = useState<TAuthenticationMode>("authentication");
  const [pending, setPending] = useState<string | null>(null);
  const requestInProgress = useRef(false);
  const attempt = useRef<(TServiceIntent & { operationKey: string }) | null>(
    null,
  );
  const [error, setError] = useState(false);
  const subjectId = subject?.id;
  const selected = conversations?.items.find(
    ({ taskId }) => taskId === conversations.selectedTaskId,
  );
  const thread = !screen
    ? selected
    : screen.kind === "thread" && screen.subjectId === subjectId
      ? screen
      : undefined;
  const kind = thread
    ? "thread"
    : screen?.kind === "thread"
      ? "menu"
      : (screen?.kind ?? "menu");
  const service =
    screen?.kind === "service"
      ? catalog?.services.find(
          ({ productId }) => productId === screen.productId,
        )
      : undefined;

  const openThread = useCallback<IConsultantThreadProps["onOrderThreadOpen"]>(
    ({ chatId, threadId }) => {
      if (subjectId) {
        onScreenChange({ kind: "thread", subjectId, chatId, threadId });
      }
    },
    [onScreenChange, subjectId],
  );

  const run = useCallback(
    async (command: TAgentServicesCommand, pendingId: string) => {
      if (!subjectId || requestInProgress.current) return false;
      requestInProgress.current = true;
      setError(false);
      setPending(pendingId);
      try {
        const { view } = await mutateAsync({ id: subjectId, data: command });
        if (command.operation === "exit") {
          onScreenChange({ kind: "menu" });
        } else if (view) {
          openThread(view);
        } else {
          throw new Error("The selected conversation was missing");
        }
        return true;
      } catch {
        setError(true);
        return false;
      } finally {
        requestInProgress.current = false;
        setPending(null);
      }
    },
    [mutateAsync, onScreenChange, openThread, subjectId],
  );

  const start = useCallback(
    async (intent: TServiceIntent) => {
      if (requestInProgress.current) return;
      if (!subjectId) {
        setMode("authentication");
        onScreenChange({ kind: "sign-in", next: intent });
        return;
      }
      const previous = attempt.current;
      if (
        previous?.operation !== intent.operation ||
        previous.productId !== intent.productId
      ) {
        attempt.current = { ...intent, operationKey: crypto.randomUUID() };
      }
      if (attempt.current && (await run(attempt.current, intent.operation))) {
        attempt.current = null;
      }
    },
    [onScreenChange, run, subjectId],
  );

  const openService = useCallback(
    (productId: string) => onScreenChange({ kind: "service", productId }),
    [onScreenChange],
  );
  const resume = useCallback(
    (taskId: string) => void run({ operation: "resume", taskId }, taskId),
    [run],
  );
  function openOrders() {
    setMode("authentication");
    onScreenChange(
      subjectId ? { kind: "orders" } : { kind: "sign-in", next: "orders" },
    );
  }
  function back() {
    setError(false);
    if (screen?.kind === "service") {
      onScreenChange({ kind: "catalog" });
    } else if (
      screen?.kind === "sign-in" &&
      screen.next !== "orders" &&
      screen.next.productId
    ) {
      onScreenChange({ kind: "service", productId: screen.next.productId });
    } else {
      onScreenChange({ kind: "menu" });
    }
  }

  const failure = error && (
    <p role="alert" className="text-sm text-destructive">
      {ru
        ? "Действие не выполнено. Попробуйте ещё раз."
        : "The action failed. Try again."}
    </p>
  );

  if (thread && subject) {
    return (
      <>
        <div className="flex shrink-0 items-center gap-3 border-b border-border px-4 py-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={Boolean(pending)}
            onClick={() => void run({ operation: "exit" }, "exit")}
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            {ru ? "Выйти" : "Exit"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={Boolean(pending)}
            onClick={() => onScreenChange({ kind: "catalog" })}
          >
            <BookOpen aria-hidden="true" className="size-4" />
            {ru ? "Каталог" : "Catalog"}
          </Button>
          {failure}
        </div>
        <ConsultantThread
          language={language}
          subject={subject}
          chatId={thread.chatId}
          threadId={thread.threadId}
          onOrderThreadOpen={openThread}
        />
      </>
    );
  }

  if ((!screen && conversationsPending) || pending === "exit") {
    return (
      <p role="status" className="p-4 text-sm text-muted-foreground">
        {ru ? "Загружаем меню…" : "Loading menu…"}
      </p>
    );
  }

  const orders =
    kind === "orders" ||
    (screen?.kind === "sign-in" &&
      screen.next === "orders" &&
      Boolean(subject));
  const title = orders
    ? ru
      ? "Мои заказы"
      : "My orders"
    : kind === "catalog"
      ? ru
        ? "Каталог"
        : "Catalog"
      : service
        ? localizedText(service.title, language) || service.slug
        : undefined;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5">
      <div className="grid gap-4">
        {kind !== "menu" && (
          <div className="flex items-center gap-3">
            <Button type="button" size="sm" variant="ghost" onClick={back}>
              <ChevronLeft aria-hidden="true" className="size-4" />
              {ru ? "Назад" : "Back"}
            </Button>
            {title && (
              <h2 className="min-w-0 text-base font-semibold">{title}</h2>
            )}
          </div>
        )}
        {failure}

        {kind === "menu" && (
          <div className="grid gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-12 justify-start"
              onClick={() => onScreenChange({ kind: "catalog" })}
            >
              <BookOpen aria-hidden="true" className="size-4" />
              {ru ? "Каталог" : "Catalog"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-12 justify-start"
              disabled={
                !catalog?.consultation || pending === "open-consultation"
              }
              onClick={() => void start({ operation: "open-consultation" })}
            >
              <MessageCircle aria-hidden="true" className="size-4" />
              {pending === "open-consultation"
                ? ru
                  ? "Открываем…"
                  : "Opening…"
                : ru
                  ? "Консультант"
                  : "Consultant"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-12 justify-start"
              onClick={openOrders}
            >
              <ClipboardList aria-hidden="true" className="size-4" />
              {ru ? "Мои заказы" : "My orders"}
            </Button>
          </div>
        )}

        {kind === "catalog" &&
          (catalog ? (
            <Catalog
              language={language}
              catalog={catalog}
              onSelect={openService}
            />
          ) : catalogPending ? (
            <p role="status" className="text-sm text-muted-foreground">
              {ru ? "Загружаем каталог…" : "Loading the catalog…"}
            </p>
          ) : (
            <div className="grid justify-items-start gap-3">
              <p role="alert" className="text-sm">
                {ru
                  ? "Не удалось загрузить каталог."
                  : "Could not load the catalog."}
              </p>
              <Button type="button" variant="outline" onClick={retryCatalog}>
                {ru ? "Повторить" : "Retry"}
              </Button>
            </div>
          ))}

        {service && (
          <div className="grid gap-3">
            {localizedText(service.description, language) && (
              <p className="text-sm leading-6 text-muted-foreground">
                {localizedText(service.description, language)}
              </p>
            )}
            {localizedText(service.pricingLabel, language) && (
              <p className="whitespace-pre-line text-sm font-medium">
                {localizedText(service.pricingLabel, language)}
              </p>
            )}
            {service.order && (
              <Button
                type="button"
                disabled={pending === "order-service"}
                onClick={() =>
                  void start({
                    operation: "order-service",
                    productId: service.productId,
                  })
                }
              >
                {pending === "order-service"
                  ? ru
                    ? "Открываем заказ…"
                    : "Opening order…"
                  : ru
                    ? "Заказать"
                    : "Order"}
              </Button>
            )}
            {service.consultation && (
              <Button
                type="button"
                variant="outline"
                disabled={pending === "open-consultation"}
                onClick={() =>
                  void start({
                    operation: "open-consultation",
                    productId: service.productId,
                  })
                }
              >
                {ru
                  ? "Обсудить с консультантом"
                  : "Discuss with the consultant"}
              </Button>
            )}
            <Button asChild variant="ghost">
              <Link
                href={`/${language}/framework/services/${encodeURIComponent(service.slug)}?offer=${encodeURIComponent(service.offerId)}`}
              >
                {ru ? "Страница услуги" : "Service page"}
              </Link>
            </Button>
          </div>
        )}

        {orders &&
          (conversations ? (
            <Conversations
              language={language}
              items={conversations.items}
              onResume={resume}
              pendingTaskId={pending}
            />
          ) : conversationsPending ? (
            <p role="status" className="text-sm text-muted-foreground">
              {ru ? "Загружаем заказы…" : "Loading orders…"}
            </p>
          ) : (
            <div className="grid justify-items-start gap-3">
              <p role="alert" className="text-sm">
                {ru
                  ? "Не удалось загрузить заказы."
                  : "Could not load your orders."}
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={retryConversations}
              >
                {ru ? "Повторить" : "Retry"}
              </Button>
            </div>
          ))}

        {screen?.kind === "sign-in" &&
          (!subject ? (
            <Subject
              key={mode}
              isServer={false}
              variant="authentication-email-and-password-form-default"
              mode={mode}
              onModeChange={setMode}
              language={language}
              successHref={pathname}
              className="p-4 sm:p-5"
            />
          ) : screen.next !== "orders" ? (
            <Button
              type="button"
              disabled={Boolean(pending)}
              onClick={() => {
                if (screen.next !== "orders") void start(screen.next);
              }}
            >
              {screen.next.operation === "order-service"
                ? ru
                  ? "Заказать"
                  : "Order"
                : ru
                  ? "Открыть консультацию"
                  : "Open consultation"}
            </Button>
          ) : null)}
      </div>
    </div>
  );
}
