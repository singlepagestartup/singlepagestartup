"use client";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { WorkspaceNotice } from "../../../../shared/record-table";
import { ShoppingBag } from "lucide-react";
import { useState } from "react";
import { useWorkspaceHistory } from "../../../../rbac/useWorkspaceHistory";
import {
  Component as RbacModuleWidget,
  type IComponentProps as WidgetProps,
} from "../../../../rbac/widget";
import { storyHref, checkoutPages } from "../framework/routes";
import { orderHistory } from "./fixture";
import { WorkspacePage } from "../shared/WorkspacePage";
import { variant, type IComponentProps } from "./interface";

export function Component({
  language = "ru",
  state,
  empty,
  longValues,
  view,
  orderId,
}: IComponentProps = {}) {
  const en = language === "en";
  const [selectedId, select] = useState<string | undefined>(
    orderId ??
      (view === "detail"
        ? "a6df304c"
        : view === "subscription"
          ? "b8fa1001"
          : undefined),
  );
  const record = useWorkspaceHistory(selectedId, (id) => {
    select(id);
    if (!id && selectedId)
      requestAnimationFrame(() =>
        document.getElementById("order-" + selectedId)?.focus(),
      );
  });
  type Messages = NonNullable<
    Extract<
      WidgetProps,
      { variant: "subject-me-customer-order" }
    >["supportMessages"]
  >;
  const [conversations, setConversations] = useState<Record<string, Messages>>(
    {},
  );
  const [page, setPage] = useState(0);
  const perPage = 20;
  const title = language === "en" ? "Orders" : "Заказы";
  const list = empty
    ? []
    : orderHistory(language, view === "paginated", view === "subscription").map(
        (order, index) =>
          longValues && !index
            ? {
                ...order,
                lines: order.lines.map((line) => ({
                  ...line,
                  title:
                    language === "en"
                      ? "A year of international strategy development and competitive analysis for multiple teams"
                      : "Персональная стратегия развития нескольких направлений с международной командой и анализом конкурентов за год",
                })),
              }
            : order,
      );
  const rows = list.slice(page * perPage, (page + 1) * perPage);
  function goToPage(index: number) {
    setPage(index);
    const first = list[index * perPage];
    requestAnimationFrame(() =>
      document.getElementById("order-" + first.id)?.focus(),
    );
  }
  const selected = list.find((order) => order.id === selectedId);
  const repeatHref = selected?.checkout?.canRepeatPayment
    ? storyHref(checkoutPages["/checkout"]) +
      "&args=language:" +
      language +
      ";orderId:" +
      selected.id
    : undefined;
  return (
    <WorkspacePage
      variant={variant}
      path={
        selectedId
          ? "/rbac/subjects/orders/[ecommerce.orders.id]"
          : "/rbac/subjects/orders"
      }
      language={language}
      title={title}
      state={state}
      list={!selectedId ? "orders" : undefined}
    >
      {selectedId && !selected ? (
        <WorkspaceNotice
          icon={ShoppingBag}
          role="alert"
          title={en ? "Order unavailable." : "Заказ недоступен."}
          action={{
            label: en ? "All orders" : "Все заказы",
            onClick: () => {
              record(undefined);
              select(undefined);
            },
          }}
        />
      ) : selected ? (
        <RbacModuleWidget
          variant="subject-me-customer-order"
          order={selected}
          repeatHref={repeatHref}
          supportMessages={conversations[selected.id]}
          onMessage={(message) =>
            setConversations((prev) => ({
              ...prev,
              [selected.id]: [...(prev[selected.id] ?? []), message],
            }))
          }
          language={language}
        />
      ) : (
        <>
          <RbacModuleWidget
            variant="subject-me-customer-orders"
            language={language}
            orders={rows}
            detailHrefs={Object.fromEntries(
              rows.map((o) => [o.id, "#order-" + o.id]),
            )}
            onOpen={(id) => {
              record(id);
              select(id);
            }}
          />
          {list.length > perPage && (
            <nav
              aria-label={en ? "Order pages" : "Страницы заказов"}
              className="mx-auto -mt-2 flex w-full max-w-7xl flex-wrap items-center gap-2 px-4 pb-8 sm:px-6 lg:px-8"
            >
              <button
                type="button"
                className={settingsFormStyles.secondary}
                disabled={page === 0}
                onClick={() => goToPage(page - 1)}
              >
                {en ? "Previous" : "Назад"}
              </button>
              <button
                type="button"
                className={settingsFormStyles.secondary}
                disabled={(page + 1) * perPage >= list.length}
                onClick={() => goToPage(page + 1)}
              >
                {en ? "Next" : "Далее"}
              </button>
              <span
                role="status"
                className="ms-auto text-sm tabular-nums text-muted-foreground"
              >
                {page * perPage + 1}–{page * perPage + rows.length}{" "}
                {en ? "of" : "из"} {list.length}
              </span>
            </nav>
          )}
        </>
      )}
    </WorkspacePage>
  );
}
