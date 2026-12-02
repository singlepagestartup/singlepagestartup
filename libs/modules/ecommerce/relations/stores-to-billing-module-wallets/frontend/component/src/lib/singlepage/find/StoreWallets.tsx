import Link from "next/link";
import { Component } from "../..";
import type { IStoreWalletsProps } from "./interface";

export function StoreWallets({
  storeId,
  storeSlug,
  language,
}: IStoreWalletsProps) {
  return (
    <div className="grid min-w-0 gap-3">
      {storeSlug && (
        <Link
          className="w-fit text-primary underline"
          href={`/${language}/ecommerce/stores/${encodeURIComponent(storeSlug)}/settings`}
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
        variant="find"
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
