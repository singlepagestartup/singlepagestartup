import Link from "next/link";
import { Component } from "../../..";
import type { IStoreWalletsProps } from "./interface";

export function StoreWallets({
  storeId,
  manageWalletAssignmentsHref,
  language,
  ...navigation
}: IStoreWalletsProps) {
  return (
    <div className="grid min-w-0 gap-3">
      {manageWalletAssignmentsHref && (
        <Link
          className="w-fit text-primary underline"
          href={manageWalletAssignmentsHref}
        >
          {language === "ru"
            ? "Настроить счета магазина"
            : "Manage wallet assignments"}
        </Link>
      )}
      <Component
        key={storeId}
        language={language}
        isServer={false}
        variant="admin-v2-table"
        {...navigation}
        apiProps={{
          params: {
            filters: {
              and: [{ column: "storeId", method: "eq", value: storeId }],
            },
          },
        }}
      />
    </div>
  );
}
