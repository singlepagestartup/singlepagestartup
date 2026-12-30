"use client";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import {
  orders,
  englishOrders,
} from "../../../../rbac/subject/singlepage/me/ecommerce-module/order/list/customer-default/fixture";
import { WorkspacePage } from "../shared/WorkspacePage";
import { variant, type IComponentProps } from "./interface";

export function Component({
  language = "ru",
  state,
  empty,
  longValues,
}: IComponentProps = {}) {
  const [selectedId, select] = useState<string>();
  const title = language === "en" ? "Orders" : "Заказы";
  const list = empty
    ? []
    : (language === "en" ? englishOrders : orders).map((order, index) =>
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
  const selected = list.find((order) => order.id === selectedId);
  return (
    <WorkspacePage
      variant={variant}
      path="/rbac/subjects/orders"
      language={language}
      title={title}
      state={state}
    >
      {selected ? (
        <>
          <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 lg:px-8">
            <button
              autoFocus
              type="button"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
              onClick={() => {
                select(undefined);
                requestAnimationFrame(() =>
                  document.getElementById("order-" + selected.id)?.focus(),
                );
              }}
            >
              <ArrowLeft size={16} aria-hidden />
              {title}
            </button>
          </div>
          <RbacModuleWidget
            variant="subject-me-customer-order"
            order={selected}
            language={language}
          />
        </>
      ) : (
        <RbacModuleWidget
          variant="subject-me-customer-orders"
          language={language}
          orders={list}
          detailHrefs={Object.fromEntries(
            list.map((o) => [o.id, "#order-" + o.id]),
          )}
          onOpen={select}
        />
      )}
    </WorkspacePage>
  );
}
