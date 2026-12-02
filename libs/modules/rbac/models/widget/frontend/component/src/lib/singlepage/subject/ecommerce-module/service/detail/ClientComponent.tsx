"use client";

import { api } from "@sps/rbac/models/subject/sdk/client";
import { useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";
import type { IBookingProps } from "./interface";

type TBookingAuthenticationMode =
  "authentication" | "registration" | "forgot-password";

function GuestBooking({
  scope,
  language,
  children,
}: {
  scope: Parameters<typeof api.customerWorkAvailability>[0];
  language: string;
  children: ReactNode;
}) {
  const availability = api.customerWorkAvailability(scope);
  if (availability.data?.workFundingRequired) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {language === "ru"
          ? "Заказ временно недоступен. Магазин настраивает оплату работы исполнителя в USD."
          : "Booking is temporarily unavailable while the store sets up USD payments to the agent."}
      </p>
    );
  }
  return children;
}

export function Component({
  language,
  ecommerceModuleProduct,
  ecommerceModuleStore,
  ecommerceModuleOfferId,
}: IBookingProps) {
  const [mode, setMode] =
    useState<TBookingAuthenticationMode>("authentication");
  const pathname = usePathname();
  const returnPath = `${pathname}?offer=${encodeURIComponent(ecommerceModuleOfferId)}#booking`;
  const signIn = (
    <Subject
      key={mode}
      isServer={false}
      variant="authentication-email-and-password-form-default"
      mode={mode}
      onModeChange={setMode}
      language={language}
      successHref={returnPath}
      className="p-4 sm:p-5"
    />
  );
  return (
    <Subject
      language={language}
      isServer={false}
      variant="authentication-me-default"
      fallback={signIn}
    >
      {({ data, authenticated }) =>
        data && authenticated ? (
          <Subject
            isServer={false}
            variant="me-ecommerce-module-product-cart-default"
            dataSource="props"
            data={data}
            ecommerceModuleProduct={ecommerceModuleProduct}
            ecommerceModuleStore={ecommerceModuleStore}
            ecommerceModuleOfferId={ecommerceModuleOfferId}
            language={language}
            withOneStepCheckout
            openServiceDiscussionOnSubmit
          />
        ) : data ? (
          <GuestBooking
            language={language}
            scope={{
              id: data.id,
              storeId: ecommerceModuleStore.id,
              productId: ecommerceModuleProduct.id,
              offerId: ecommerceModuleOfferId,
            }}
          >
            {signIn}
          </GuestBooking>
        ) : (
          signIn
        )
      }
    </Subject>
  );
}
