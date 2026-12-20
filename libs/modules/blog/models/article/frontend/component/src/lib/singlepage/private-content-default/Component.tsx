import type { IComponentProps } from "./interface";
import { Placements } from "@sps/shared-frontend-components/singlepage/default/Placements";
import { LockKeyhole, CircleCheck } from "lucide-react";
export function Component(props: IComponentProps) {
  const ru = props.language === "ru";
  const choices = props.accessActions?.length ? props.accessActions : undefined;
  return (
    <section
      data-module="blog"
      data-variant="private-content-default"
      data-access={props.access}
      className="min-w-0 rounded-3xl border border-border bg-card p-6 sm:p-8"
    >
      {props.access === "granted" ? (
        <>
          <p className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <CircleCheck className="size-5" aria-hidden="true" />
            {ru ? "Закрытые материалы" : "Private content"}
          </p>
          {props.children}
        </>
      ) : props.access === "checking" ? (
        <div role="status" aria-busy="true" className="space-y-4">
          <p>{ru ? "Проверяем доступ…" : "Checking your access…"}</p>
          <div
            aria-hidden="true"
            className="h-24 rounded-2xl bg-muted motion-safe:animate-pulse"
          />
        </div>
      ) : (
        <div className="flex flex-col items-start gap-5 sm:flex-row">
          <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-muted">
            <LockKeyhole className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {ru ? "Закрытые материалы" : "Private content"}
            </p>
            <h2 className="text-2xl font-semibold">
              {props.access === "error"
                ? ru
                  ? "Не удалось проверить доступ"
                  : "Access could not be checked"
                : props.access === "expired"
                  ? ru
                    ? "Продлите подписку"
                    : "Renew your subscription"
                  : ru
                    ? "Продолжить чтение"
                    : "Continue reading"}
            </h2>
            <p className="mt-3 max-w-xl text-base leading-7 text-muted-foreground">
              {props.access === "error"
                ? ru
                  ? "Попробуйте проверить доступ ещё раз."
                  : "Try checking your access again."
                : props.access === "guest"
                  ? ru
                    ? "Войдите в аккаунт, которому предоставлен доступ."
                    : "Sign in with an account that has access."
                  : choices
                    ? ru
                      ? "Чтобы открыть продолжение, достаточно любого из этих продуктов."
                      : "Any one of these products gives you access to the rest of this article."
                    : !props.actionHref
                      ? ru
                        ? "Автор ограничил доступ к продолжению."
                        : "The author has restricted access to this content."
                      : ru
                        ? "Чтобы открыть продолжение, войдите в аккаунт с доступом или выберите предложение."
                        : "Sign in with an account that has access or choose an offer to continue."}
            </p>
            {props.access === "error" ? (
              <button
                type="button"
                onClick={props.onRetry}
                className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground"
              >
                {ru ? "Повторить" : "Try again"}
              </button>
            ) : choices ? (
              <ul className="mt-5 grid min-w-0 gap-2">
                {choices.map(({ id, href, title, label, placementIds }) => (
                  <li key={id}>
                    <Placements
                      module="blog"
                      relation="articles-to-ecommerce-module-products"
                      variant={props.variant}
                      ids={placementIds ?? []}
                    >
                      <a
                        data-module="ecommerce"
                        data-model="product"
                        data-id={id}
                        data-variant={props.variant}
                        href={href}
                        className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-xl border border-border px-4 py-3 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        <span className="min-w-0 wrap-anywhere font-semibold">
                          {title}
                        </span>
                        <span className="text-muted-foreground">
                          {label} <span aria-hidden="true">→</span>
                        </span>
                      </a>
                    </Placements>
                  </li>
                ))}
              </ul>
            ) : props.actionHref ? (
              <Placements
                module="blog"
                relation="articles-to-ecommerce-module-products"
                variant={props.variant}
                ids={props.actionProduct?.placementIds ?? []}
              >
                <a
                  {...(props.actionProduct && {
                    "data-module": "ecommerce",
                    "data-model": "product",
                    "data-id": props.actionProduct.id,
                    "data-variant": props.variant,
                  })}
                  href={props.actionHref}
                  className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground"
                >
                  {props.actionLabel ??
                    (props.access === "guest"
                      ? ru
                        ? "Войти"
                        : "Sign in to continue"
                      : props.access === "expired"
                        ? ru
                          ? "Продлить подписку"
                          : "Renew subscription"
                        : ru
                          ? "Варианты доступа"
                          : "View options")}
                </a>
              </Placements>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}
