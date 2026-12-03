"use client";

import { Component as BillingModuleWallet } from "@sps/billing/models/wallet/frontend/component";
import type { IComponentProps } from "../interface";
import { StoreWallets } from "@sps/ecommerce/relations/stores-to-billing-module-wallets/frontend/component";
import { Component as ParentComponent } from "@sps/ecommerce/models/store/frontend/component";
import { Component as StoresToAttributes } from "@sps/ecommerce/relations/stores-to-attributes/frontend/component";
import { Component as StoresToProducts } from "@sps/ecommerce/relations/stores-to-products/frontend/component";
import { Component as StoresToOrders } from "@sps/ecommerce/relations/stores-to-orders/frontend/component";

export function Component({
  language,
  billingModuleWalletHref,
  storeWalletAssignmentsHref,
}: Pick<
  IComponentProps,
  "language" | "billingModuleWalletHref" | "storeWalletAssignmentsHref"
>) {
  return (
    <ParentComponent
      language={language}
      isServer={false}
      variant="admin-table"
      adminForm={(props) => {
        return (
          <ParentComponent
            language={props.language}
            isServer={false}
            data={props.data}
            variant="admin-form"
            storesToBillingModuleWallets={({ data, language }) => (
              <StoreWallets
                language={language}
                storeId={data.id}
                manageWalletAssignmentsHref={storeWalletAssignmentsHref?.(
                  data.slug,
                )}
                billingModuleWalletHref={billingModuleWalletHref}
                rightModelAdminFormLabel="Wallet"
                rightModelAdminForm={({ data }) =>
                  data && (
                    <BillingModuleWallet
                      language={language}
                      isServer={false}
                      variant="admin-v2-details"
                      walletId={data.walletId}
                    />
                  )
                }
              />
            )}
            storesToAttributes={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <StoresToAttributes
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "storeId",
                            method: "eq",
                            value: data.id,
                          },
                        ],
                      },
                    },
                  }}
                />
              );
            }}
            storesToProducts={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <StoresToProducts
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "storeId",
                            method: "eq",
                            value: data.id,
                          },
                        ],
                      },
                    },
                  }}
                />
              );
            }}
            storesToOrders={({ data, isServer }) => {
              if (!data) {
                return;
              }

              return (
                <StoresToOrders
                  language={props.language}
                  isServer={isServer}
                  variant="admin-table"
                  apiProps={{
                    params: {
                      filters: {
                        and: [
                          {
                            column: "storeId",
                            method: "eq",
                            value: data.id,
                          },
                        ],
                      },
                    },
                  }}
                />
              );
            }}
          />
        );
      }}
    />
  );
}
