import { cn, isAdminRoute } from "@sps/shared-frontend-client-utils";
import { Button } from "@sps/shared-ui-shadcn";
import { ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import { IComponentProps } from "./interface";
import { ADMIN_BASE_PATH } from "@sps/shared-utils";
import { Component as PaymentIntent } from "./payment-intent/Component";
import { Component as Invoice } from "./invoice/Component";
import { Component as Currency } from "./currency/Component";
import { Component as Widget } from "./widget/Component";
import { AdminV2Wallet } from "@sps/billing/models/wallet/frontend/component";
import { AdminV2Transaction } from "@sps/billing/models/transaction/frontend/component";

export function Component(props: IComponentProps) {
  const isCurrentModule = isAdminRoute(props.url, "billing");

  return (
    <div
      className={cn(
        "rounded-md",
        props.className,
        isCurrentModule &&
          `bg-slate-50 border ${isCurrentModule ? "border-black" : "border-slate-200"} p-1.5`,
      )}
    >
      <Button
        asChild
        type="button"
        variant="outline"
        data-module="billing"
        className={cn(
          "!w-full justify-between rounded-md border px-3 py-2 text-left text-sm",
          isCurrentModule
            ? "border-black bg-slate-900 text-white shadow-sm hover:bg-slate-900 hover:text-white"
            : "border-transparent text-slate-700 hover:border-slate-200 hover:bg-white",
        )}
      >
        <Link href={`${ADMIN_BASE_PATH}/billing`}>
          <span className="inline-flex min-w-0 items-center gap-2">
            <span className="truncate">Billing</span>
          </span>

          <span className="inline-flex items-center gap-1.5">
            {isCurrentModule ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </span>
        </Link>
      </Button>

      {isCurrentModule ? (
        <div className="mt-2 space-y-1 pl-3">
          <PaymentIntent
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <Invoice
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <Currency
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
          <AdminV2Wallet
            language={props.language}
            variant="admin-v2-sidebar-item"
            isServer={props.isServer}
            url={props.url}
          />
          <AdminV2Transaction
            language={props.language}
            isServer={props.isServer}
            variant="admin-v2-sidebar-item"
            url={props.url}
          />
          <Widget
            language={props.language}
            isServer={props.isServer}
            url={props.url}
          />
        </div>
      ) : null}
    </div>
  );
}
