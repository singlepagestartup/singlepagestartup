"use client";
import {
  CheckoutProvider,
  depositPaymentProviders,
  depositTestPayment,
  DepositTestPaymentResult,
} from "./DepositPayment";
import { isMeteredPaymentMode } from "@sps/ecommerce/models/order/sdk/model";

import {
  DepositWallet,
  selectedDepositWallet,
  useDepositWalletSelection,
  type IDepositWallet,
} from "./DepositWallet";
import { WalletCheckout } from "./WalletCheckout";
import { IComponentPropsExtended } from "./interface";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { Button, Form } from "@sps/shared-ui-shadcn";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { useCallback, useRef, useState } from "react";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { ReceiptEmail } from "./ReceiptEmail";
import { CheckoutForm } from "./CheckoutForm";
import { OrderComment } from "./OrderComment";
import {
  orderCheckoutAnchor,
  walletCheckoutVersion,
} from "../list/checkout-default/utils";
import { cn } from "@sps/shared-frontend-client-utils";

import { orderCheckoutProviders as providers } from "@sps/rbac/models/subject/sdk/model/src/lib/order-work";

const formSchema = z.object({
  provider: z.enum(providers),
  email: z.email(),
  comment: z.string().trim().optional(),
  ecommerceModule: z.object({
    orders: z.array(
      z.object({
        id: z.string(),
      }),
    ),
  }),
});

export function Component(props: IComponentPropsExtended) {
  const order = props.ecommerceModuleOrder;
  const work = order.cartDetails?.work;
  if (isMeteredPaymentMode(work?.paymentTiming)) return null;
  const discussion = order.cartDetails?.discussion;
  const ongoing =
    discussion &&
    work?.state === "awaiting-payment" &&
    work.orderId === order.id &&
    work.storeId === discussion.storeId;
  const discussionHref = ongoing
    ? `/${props.language}/social/chats/${encodeURIComponent(discussion.chatId)}/threads/${encodeURIComponent(discussion.threadId)}`
    : undefined;
  return (
    <OrderCheckout
      key={props.data.id + ":" + order.id}
      currencyId={order.cartDetails?.billingModuleCurrencyId}
      currencyCode={order.cartDetails?.totals
        ?.find(
          (row) =>
            row.billingModuleCurrency.id ===
            order.cartDetails?.billingModuleCurrencyId,
        )
        ?.billingModuleCurrency.slug?.toUpperCase()}
      checkoutVersion={walletCheckoutVersion(order)}
      depositWallets={order.cartDetails?.depositWallets}
      allowedProviders={order.cartDetails?.depositPaymentProviders}
      subject={props.data}
      orderId={order.id}
      language={props.language}
      disabled={props.disabled}
      className={props.className}
      discussionHref={discussionHref}
    />
  );
}

interface IOrderCheckoutProps {
  subject: { id: string; authenticated?: boolean };
  orderId: string;
  currencyId?: string;
  currencyCode?: string;
  checkoutVersion: string;
  depositWallets?: IDepositWallet[];
  allowedProviders?: string[];
  language: string;
  disabled?: boolean;
  className?: string;
  discussionHref?: string;
}

export function OrderCheckout(props: IOrderCheckoutProps) {
  const router = useRouter();
  const ecommerceModuleOrderCheckout = api.ecommerceModuleOrderCheckout({});
  const [selectedId, setSelectedId] = useDepositWalletSelection();
  const deposit = selectedDepositWallet(props.depositWallets, selectedId);
  const availableProviders = props.depositWallets
    ? depositPaymentProviders(props.allowedProviders)
    : providers;
  const [testPayment, setTestPayment] =
    useState<ReturnType<typeof depositTestPayment>>();
  const needsWallet = Boolean(props.depositWallets && !deposit);
  const [error, setError] = useState("");
  const submitting = useRef(false);

  const checkoutId = orderCheckoutAnchor(props.orderId);
  const revealLinkedCheckout = useCallback(
    (element: HTMLElement | null) => {
      if (!element || window.location.hash !== `#${checkoutId}`) return;
      if (element instanceof HTMLDetailsElement) element.open = true;
      element.scrollIntoView?.({ block: "start" });
    },
    [checkoutId],
  );

  const form = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: {
      provider: availableProviders[0],
      email: "",
      comment: "",
      ecommerceModule: {
        orders: [
          {
            id: props.orderId,
          },
        ],
      },
    },
  });

  async function onSubmit({ comment, ...data }: z.infer<typeof formSchema>) {
    if (
      props.disabled ||
      needsWallet ||
      (props.depositWallets && !availableProviders.includes(data.provider)) ||
      submitting.current ||
      ecommerceModuleOrderCheckout.isPending
    )
      return;
    submitting.current = true;
    setError("");
    try {
      const result = await ecommerceModuleOrderCheckout.mutateAsync({
        id: props.subject.id,
        data: {
          ...data,
          ...(deposit && { depositWalletId: deposit.id }),
          ecommerceModule: { orders: [{ id: props.orderId }] },
          ...(comment ? { comment } : {}),
        },
      });
      const test = depositTestPayment(
        deposit?.id,
        result.billingModule.invoices,
        props.orderId,
      );
      if (test) {
        setTestPayment(test);
        return;
      }
      const invoice = result.billingModule.invoices[0];
      if (invoice?.provider === "dummy" || invoice?.status === "paid") {
        if (props.discussionHref) {
          router.replace(props.discussionHref);
          return;
        }
      }
      const paymentUrl = invoice?.paymentUrl;
      if (!paymentUrl)
        throw new Error(
          props.language === "ru"
            ? "Платёжная ссылка не получена."
            : "No payment link was returned.",
        );
      window.location.href = paymentUrl;
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Checkout could not be completed.",
      );
    } finally {
      submitting.current = false;
    }
  }

  const title =
    props.language === "ru" ? "Оплатить этот заказ" : "Pay for this order";
  const className = cn(
    "min-w-0 rounded-xl border border-border",
    props.className,
  );
  const fields = (
    <CheckoutForm
      form={form}
      onSubmit={form.handleSubmit(onSubmit)}
      className="space-y-3 border-t border-border p-4"
    >
      {props.depositWallets && (
        <DepositWallet
          wallets={props.depositWallets}
          currencyCode={props.currencyCode}
          selectedId={selectedId}
          onChange={setSelectedId}
          language={props.language}
        />
      )}
      <CheckoutProvider
        deposit={Boolean(props.depositWallets)}
        providers={availableProviders}
        language={props.language}
        form={form}
      />
      <ReceiptEmail
        subject={props.subject}
        form={form}
        label={props.language === "ru" ? "Email для чека" : "Receipt email"}
        placeholder="name@example.com"
      />
      <OrderComment form={form} language={props.language} />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button
        type="submit"
        variant="primary"
        className="min-h-11 w-full rounded-xl"
        disabled={
          props.disabled ||
          needsWallet ||
          !availableProviders.length ||
          ecommerceModuleOrderCheckout.isPending
        }
      >
        {props.language === "ru" ? "Перейти к оплате" : "Continue to payment"}
      </Button>
    </CheckoutForm>
  );

  if (testPayment)
    return (
      <DepositTestPaymentResult
        payment={testPayment}
        language={props.language}
      />
    );
  return (
    <Form {...form}>
      <details
        data-module="rbac"
        data-model="subject"
        data-id={props.subject.id}
        data-variant="ecommerce-module-order-checkout-default"
        id={checkoutId}
        ref={revealLinkedCheckout}
        className={className}
      >
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">
          {title}
        </summary>
        {fields}
        {!props.depositWallets && props.currencyId && (
          <WalletCheckout
            subjectId={props.subject.id}
            orderId={props.orderId}
            currencyId={props.currencyId}
            checkoutVersion={props.checkoutVersion}
            disabled={props.disabled}
            language={props.language}
          />
        )}
      </details>
    </Form>
  );
}
