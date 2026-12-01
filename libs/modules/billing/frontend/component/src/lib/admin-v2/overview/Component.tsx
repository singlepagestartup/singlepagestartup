import { IComponentProps } from "./interface";
import {
  getAdminRoutePath,
  isAdminRoute,
} from "@sps/shared-frontend-client-utils";
import { Component as PaymentIntent } from "./payment-intent";
import { Component as Invoice } from "./invoice";
import { Component as Currency } from "./currency";
import { Component as Widget } from "./widget";

export function Component(props: IComponentProps) {
  const isCurrentModule = isAdminRoute(props.url, "billing");
  const isOverviewRoute = getAdminRoutePath(props.url) === "/billing";

  if (!isCurrentModule) {
    return null;
  }

  return (
    <main className="flex-1 overflow-auto bg-background p-6">
      <div className="mx-auto max-w-7xl space-y-4">
        {isOverviewRoute ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            <PaymentIntent variant="admin-v2-card" isServer={props.isServer} />
            <Invoice variant="admin-v2-card" isServer={props.isServer} />
            <Currency variant="admin-v2-card" isServer={props.isServer} />
            <Widget variant="admin-v2-card" isServer={props.isServer} />
          </div>
        ) : null}

        {isAdminRoute(props.url, "billing", "currencies-to-currencies") && (
          <section className="space-y-4">
            <h1 className="text-3xl font-bold tracking-tight">
              {props.language === "ru"
                ? "Валютные пары и курсы"
                : "Currency pairs and rates"}
            </h1>
            {props.renderCurrencySources?.()}
          </section>
        )}

        <PaymentIntent
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Invoice
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Currency
          language={props.language}
          renderCurrencySources={props.renderCurrencySources}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Widget
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
      </div>
    </main>
  );
}
