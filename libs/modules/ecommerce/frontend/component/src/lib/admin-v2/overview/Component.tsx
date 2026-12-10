import { IComponentProps } from "./interface";
import {
  getAdminRoutePath,
  isAdminRoute,
} from "@sps/shared-frontend-client-utils";
import { Component as Product } from "./product";
import { Component as Attribute } from "./attribute";
import { Component as AttributeKey } from "./attribute-key";
import { Component as Category } from "./category";
import { Component as Order } from "./order";
import { Component as Store } from "./store";
import { Component as Widget } from "./widget";

export function Component(props: IComponentProps) {
  const isCurrentModule = isAdminRoute(props.url, "ecommerce");
  const isOverviewRoute = getAdminRoutePath(props.url) === "/ecommerce";

  if (!isCurrentModule) {
    return null;
  }

  return (
    <main className="flex-1 overflow-auto bg-background p-6">
      <div className="mx-auto max-w-7xl space-y-4">
        {isOverviewRoute ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Product
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Attribute
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <AttributeKey
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Category
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Order
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Store
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
            <Widget
              language={props.language}
              variant="admin-v2-card"
              isServer={props.isServer}
            />
          </div>
        ) : null}

        <Product
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Attribute
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <AttributeKey
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Category
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Order
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
        <Store
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
          billingModuleWalletHref={props.billingModuleWalletHref}
          storeWalletAssignmentsHref={props.storeWalletAssignmentsHref}
        />
        <Widget
          language={props.language}
          variant="admin-v2-table"
          isServer={props.isServer}
          url={props.url}
        />
      </div>
    </main>
  );
}
