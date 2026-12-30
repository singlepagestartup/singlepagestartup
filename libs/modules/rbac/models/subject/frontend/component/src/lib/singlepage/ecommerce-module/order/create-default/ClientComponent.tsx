"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@sps/rbac/models/subject/sdk/client";
import { api as ecommerceModuleStoresToProductsApi } from "@sps/ecommerce/relations/stores-to-products/sdk/client";
import { api as ecommerceModuleStoreApi } from "@sps/ecommerce/models/store/sdk/client";
import { api as billingModuleCurrencyApi } from "@sps/billing/models/currency/sdk/client";
import { Button } from "@sps/shared-ui-shadcn";
import { Select } from "@sps/ui-adapter";
import { cn, formatCurrencyAmount } from "@sps/shared-frontend-client-utils";
import { ECOMMERCE_ORDER_LINE_QUANTITY_BOUNDS as quantityBounds } from "@sps/shared-utils";
import { subscriptionIntervalLabel } from "@sps/ecommerce/models/order/sdk/model";
import Link from "next/link";
import {
  attachedProductDraftKey,
  type ICustomerWorkView,
  type IEcommerceCartSelection,
} from "@sps/rbac/models/subject/sdk/model";
import {
  getStoreOffersForProduct,
  offerUsesOrderDiscussion,
  type IOfferServiceOption,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model";
import { DeliveryAddress } from "../list/checkout-default/DeliveryAddress";
import {
  ServiceCard,
  ServiceOptions,
} from "../list/checkout-default/ServiceCard";
import { QuantityInput } from "../list/checkout-default/QuantityInput";
import { useOfferPriceSelection } from "./OfferPrice";
import { WorkTokenTariff } from "./customer-work/WorkTokenTariff";
import type { IClientProps, IConfiguredPurchase } from "./interface";

interface IServiceIntent {
  offerId: string;
  serviceKey?: string;
  quantity: string;
}
interface IDraft {
  offerId: string;
  currencyId: string;
  manualPriceSelection: boolean;
  quantity: string;
  address: string;
  method: string;
  services: Record<string, string>;
  transfer: IServiceIntent[] | null;
}

interface IQuantityPolicy {
  productId: string;
  singleUnitPerOrder: boolean;
}

const input =
  "min-h-11 w-full min-w-0 rounded-xl border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:opacity-50";
const incompleteCodes = new Set(["address_required"]);

export function Component(props: IClientProps) {
  const ru = props.language === "ru";
  const router = useRouter();
  const search = useSearchParams();
  const requestedOfferId =
    props.ecommerceModuleOfferId ?? search.get("offer") ?? "";
  const consultationTaskId = search.get("consultation") ?? "";
  const formId = useId();
  const createOrder = api.ecommerceModuleOrderCreate({});
  function initialDraft(): IDraft {
    return {
      offerId: requestedOfferId,
      currencyId: "",
      manualPriceSelection: false,
      quantity: "1",
      address: "",
      method: "",
      services: {},
      transfer: null,
    };
  }
  const [draft, setDraft] = useState<IDraft>(initialDraft);
  const [requestedDraft, setRequestedDraft] = useState<IDraft>(draft);
  const draftRef = useRef(draft);
  const identity = `${props.data.id}:${props.ecommerceModuleProduct.id}:${props.ecommerceModuleStore?.id ?? ""}`;
  const currentIdentity = useRef(identity);
  currentIdentity.current = identity;
  const knownOptions = useRef(
    new Map<string, Map<string, IOfferServiceOption>>(),
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [error, setError] = useState("");
  const [addedOfferId, setAddedOfferId] = useState<string>();
  const submitting = useRef(false);
  const [quotedQuantityPolicy, setQuotedQuantityPolicy] =
    useState<IQuantityPolicy>();
  const productId = props.ecommerceModuleProduct.id;
  const quantityPolicy =
    quotedQuantityPolicy?.productId === productId
      ? quotedQuantityPolicy
      : undefined;
  const knownSingleUnit =
    Boolean(props.ecommerceModuleProduct.singleUnitPerOrder) ||
    quantityPolicy?.singleUnitPerOrder === true;
  const offersQuery = props.offersQuery;
  const productOffers = getStoreOffersForProduct({
    offers: offersQuery.data ?? [],
    product: props.ecommerceModuleProduct,
    storeId: props.ecommerceModuleStore?.id,
  });
  const returnOffer = productOffers.find(({ id }) => id === requestedOfferId);
  const consultationQuery = api.customerWork({
    id: props.data.id,
    storeId: returnOffer?.storeId ?? "",
    taskId: consultationTaskId,
    enabled: Boolean(consultationTaskId && returnOffer),
  });
  const consultation = consultationQuery.data;
  const newServiceOrder =
    props.ecommerceModuleProduct.kind === "service" &&
    returnOffer &&
    consultation?.offerId === returnOffer.id &&
    !consultation.orderId;
  const offers = productOffers.filter(
    (offer) =>
      (newServiceOrder && offer.id === returnOffer?.id) ||
      !props.excludedOfferIds?.includes(offer.id),
  );
  function offerForDraft(value: IDraft) {
    return value.offerId
      ? offers.find((offer) => offer.id === value.offerId)
      : offers[0];
  }
  const selected = offerForDraft(draft);
  const continueConsultation =
    newServiceOrder && selected?.id === returnOffer?.id;
  const consultationOffer = selected ?? returnOffer ?? productOffers[0];
  const workQuery = api.customerWorkAvailability({
    id: props.data.id,
    storeId: consultationOffer?.storeId ?? "",
    offerId: consultationOffer?.id ?? "",
    productId: props.ecommerceModuleProduct.id,
  });
  const workMetered = workQuery.data?.workMetered;
  const workTariff = workQuery.data?.workTariff;
  const canBookMeteredOffer = Boolean(
    workQuery.data?.order && workMetered && workTariff?.rates.length,
  );
  const pendingRateText = ru ? "Загружаем тариф…" : "Loading the rate…";
  const unavailableRateText = ru
    ? "Тариф сейчас недоступен."
    : "The rate is currently unavailable.";
  const usesServiceDiscussion = workQuery.data?.workPaymentMode || workMetered;
  const startsServiceDiscussion =
    props.openServiceDiscussionOnSubmit && usesServiceDiscussion;
  const workFundingRequired = Boolean(workQuery.data?.workFundingRequired);
  const bookingBlocked =
    workFundingRequired || workQuery.data?.workAgentUnavailable;
  const serviceUnavailable =
    bookingBlocked ||
    (props.openServiceDiscussionOnSubmit &&
      offerUsesOrderDiscussion(consultationOffer?.settings) &&
      !workQuery.isPending &&
      !startsServiceDiscussion);
  const question = api.askCustomerWork();
  const add = api.addCustomerWork();
  const [selectionWork, setSelectionWork] = useState<{
    identity: string;
    offerId: string;
    view: ICustomerWorkView;
  }>();
  const activeWork =
    selectionWork?.identity === identity &&
    selectionWork.offerId === selected?.id
      ? selectionWork.view
      : undefined;
  const work = activeWork;
  const [openedQuestion, setOpenedQuestion] = useState<{
    identity: string;
    href: string;
  }>();
  const workRequest = useRef<{ signature: string; key: string } | undefined>(
    undefined,
  );
  const workPending =
    question.isPending ||
    add.isPending ||
    (Boolean(consultationOffer) && workQuery.isPending);
  const pending = workPending || createOrder.isPending;

  function workKey(signature: string) {
    if (workRequest.current?.signature !== signature) {
      workRequest.current = { signature, key: crypto.randomUUID() };
    }
    return workRequest.current.key;
  }

  async function ask() {
    if (!consultationOffer || workPending) return;
    setError("");
    try {
      const result = await question.mutateAsync({
        id: props.data.id,
        data: {
          operationKey: workKey(`ask:${identity}:${consultationOffer.id}`),
          storeId: consultationOffer.storeId,
          offerId: consultationOffer.id,
          productId: props.ecommerceModuleProduct.id,
        },
      });
      workRequest.current = undefined;
      if (currentIdentity.current === identity) {
        const entryId = crypto.randomUUID();
        const product = props.ecommerceModuleProduct;
        const key = attachedProductDraftKey(
          props.data.id,
          result.chatId,
          result.threadId,
          entryId,
        );
        sessionStorage.setItem(
          key,
          JSON.stringify({
            storeId: consultationOffer.storeId,
            productId: product.id,
            offerId: consultationOffer.id,
            title: {
              [props.language]:
                product.title?.[props.language] ||
                product.title?.en ||
                product.slug ||
                (ru ? "Товар" : "Product"),
            },
            configurationKey: consultationOffer.configurationKey || undefined,
          }),
        );
        const href = `/${props.language}/social/chats/${result.chatId}/threads/${result.threadId}?question=${entryId}`;
        setOpenedQuestion({ identity, href });
        router.push(href);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : ru
            ? "Не удалось открыть обсуждение."
            : "Could not open the conversation.",
      );
    }
  }

  const requestedOffer = offerForDraft(requestedDraft);
  const storeIds = [...new Set(offers.map((offer) => offer.storeId))];
  const stores = ecommerceModuleStoreApi.find({
    params: {
      filters: { and: [{ column: "id", method: "inArray", value: storeIds }] },
    },
    reactQueryOptions: { enabled: storeIds.length > 0 },
  });

  function selectionOf(value: IDraft, id: string): IEcommerceCartSelection {
    return {
      offerId: id,
      currencyId: value.currencyId,
      quantity: knownSingleUnit ? 1 : Number(value.quantity),
      destination:
        value.method === "shipping"
          ? {
              address: value.address,
            }
          : {},
      services: Object.entries(value.services).map(([offerId, quantity]) => ({
        offerId,
        quantity: knownSingleUnit ? 1 : Number(quantity),
      })),
    };
  }
  const selection = selectionOf(draft, selected?.id ?? "");
  const requested = selectionOf(requestedDraft, requestedOffer?.id ?? "");
  const signature = JSON.stringify(selection);
  const requestedSignature = JSON.stringify(requested);
  const validNumbers =
    Number.isSafeInteger(selection.quantity) &&
    selection.quantity > 0 &&
    (selection.services ?? []).every(
      (service) =>
        Number.isSafeInteger(service.quantity) &&
        service.quantity > 0 &&
        service.quantity <= selection.quantity,
    );
  const servicesExceedProduct = (selection.services ?? []).some(
    (service) => service.quantity > selection.quantity,
  );
  const quote = ecommerceModuleStoresToProductsApi.quote({
    data: requested,
    reactQueryOptions: {
      refetchOnMount: "always",
      enabled:
        Boolean(requestedOffer) &&
        Number.isSafeInteger(requested.quantity) &&
        requested.quantity > 0 &&
        (requested.services ?? []).every(
          (service) =>
            Number.isSafeInteger(service.quantity) &&
            service.quantity > 0 &&
            service.quantity <= requested.quantity,
        ),
    },
  });
  const quotedSingleUnit =
    quote.data?.productId === productId &&
    quote.data.singleUnitPerOrder === true;
  const singleUnitPerOrder = knownSingleUnit || quotedSingleUnit;
  const metadata =
    quote.data?.offerId === selected?.id ? quote.data : undefined;
  const deposit = metadata?.productKind === "deposit";
  const meteredOffer = Boolean(workMetered || metadata?.workMetered);
  const resolvedQuote = Boolean(
    metadata && !quote.isFetching && !quote.isError,
  );
  const previousOptions = knownOptions.current.get(selected?.id ?? "");
  const options = metadata?.serviceOptions ?? [
    ...(previousOptions?.values() ?? []),
  ];
  useEffect(() => {
    if (!metadata) return;
    const known =
      knownOptions.current.get(metadata.offerId) ??
      new Map<string, IOfferServiceOption>();
    for (const option of metadata.serviceOptions) {
      known.set(option.offerId, option);
    }
    knownOptions.current.set(metadata.offerId, known);
  }, [metadata?.offerId, JSON.stringify(metadata?.serviceOptions)]);
  const orderedOptions = [...options].sort(
    (a, b) => Number(b.role === "delivery") - Number(a.role === "delivery"),
  );
  const currencyIds = metadata?.currencyIds ?? [];
  const needsCurrency =
    currencyIds.length > 0 && !currencyIds.includes(draft.currencyId);
  const currencies = billingModuleCurrencyApi.find({
    params: {
      filters: {
        and: [{ column: "id", method: "inArray", value: currencyIds }],
      },
    },
    reactQueryOptions: { enabled: currencyIds.length > 0 },
  });
  const currency =
    currencies.data?.find((currency) => currency.id === draft.currencyId) ??
    (props.billingModule?.currency?.id === draft.currencyId
      ? props.billingModule.currency
      : undefined);
  const symbol = currency?.symbol ?? "";
  const productQuantityMax = Math.min(
    quantityBounds.max,
    metadata?.availableQuantity ?? quantityBounds.max,
  );
  const productTitle =
    props.ecommerceModuleProduct.title?.[props.language] ||
    props.ecommerceModuleProduct.title?.en ||
    props.ecommerceModuleProduct.slug ||
    (ru ? "Товар" : "Product");
  const returnedServices =
    quote.data?.charges.filter((charge) => charge.role !== "product") ?? [];
  const serviceChargeMatches =
    returnedServices.every((charge) =>
      requested.services?.some(
        (service) =>
          service.offerId === charge.offerId &&
          service.quantity === charge.quantity,
      ),
    ) &&
    (quote.data?.issues.length ||
      returnedServices.length === requested.services?.length);
  const currentQuote =
    signature === requestedSignature &&
    quote.data?.offerId === selection.offerId &&
    quote.data.quantity === selection.quantity &&
    quote.data.currencyId === selection.currencyId &&
    (["address", "region"] as const).every(
      (key) =>
        (quote.data?.destination?.[key] ?? "") ===
        (selection.destination?.[key] ?? ""),
    ) &&
    serviceChargeMatches &&
    !quote.isError &&
    !quote.isFetching
      ? quote.data
      : undefined;
  const ready = Boolean(
    selected &&
    !serviceUnavailable &&
    draft.currencyId &&
    validNumbers &&
    (!singleUnitPerOrder || selection.quantity === 1) &&
    currencyIds.includes(draft.currencyId) &&
    !draft.transfer &&
    currentQuote?.version &&
    !currentQuote.issues.some((issue) => !incompleteCodes.has(issue.code)),
  );
  const paymentReady =
    ready && currentQuote?.amount !== null && !currentQuote?.issues.length;
  const cartConfiguration: IConfiguredPurchase | undefined =
    ready && selected && currentQuote
      ? {
          selection,
          storeId: selected.storeId,
          expectedQuoteVersion: currentQuote.version,
          quote: currentQuote,
          currencySymbol: symbol,
        }
      : undefined;
  const configuration =
    paymentReady && !pending && !usesServiceDiscussion
      ? cartConfiguration
      : undefined;

  function edit(update: (value: IDraft) => IDraft, wait = false) {
    if (timer.current) clearTimeout(timer.current);
    const next = update(draftRef.current);
    draftRef.current = next;
    setDraft(next);
    setError("");
    setAddedOfferId(undefined);
    if (wait) timer.current = setTimeout(() => setRequestedDraft(next), 350);
    else setRequestedDraft(next);
  }
  useEffect(() => {
    if (quotedSingleUnit && quantityPolicy?.singleUnitPerOrder !== true) {
      setQuotedQuantityPolicy({ productId, singleUnitPerOrder: true });
    } else if (resolvedQuote && !quantityPolicy) {
      setQuotedQuantityPolicy({ productId, singleUnitPerOrder: false });
    }
    if (
      singleUnitPerOrder &&
      (draftRef.current.quantity !== "1" ||
        Object.values(draftRef.current.services).some((count) => count !== "1"))
    ) {
      edit((value) => ({
        ...value,
        quantity: "1",
        services: Object.fromEntries(
          Object.keys(value.services).map((id) => [id, "1"]),
        ),
      }));
    }
  }, [
    productId,
    quantityPolicy,
    quotedSingleUnit,
    resolvedQuote,
    singleUnitPerOrder,
  ]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  useEffect(() => {
    edit(() => initialDraft());
  }, [
    props.data.id,
    props.ecommerceModuleProduct.id,
    props.ecommerceModuleStore?.id,
    requestedOfferId,
  ]);
  useEffect(() => {
    if (
      draft.offerId &&
      !offers.some((offer) => offer.id === draft.offerId) &&
      !(
        draft.offerId === requestedOfferId &&
        consultationTaskId &&
        consultationQuery.isPending
      ) &&
      !offersQuery.isPending
    ) {
      edit(() => ({ ...initialDraft(), offerId: "" }));
    }
  }, [
    props.excludedOfferIds,
    offersQuery.data,
    consultationQuery.isPending,
    newServiceOrder,
  ]);
  // Follow changes to an automatic default, but let buyers replace an explicit choice.
  const preferred = props.billingModule?.currency?.id;
  const automaticCurrency =
    resolvedQuote &&
    needsCurrency &&
    (!draft.currencyId || (!draft.manualPriceSelection && currentQuote))
      ? preferred && currencyIds.includes(preferred)
        ? preferred
        : currencyIds[0]
      : undefined;
  useEffect(() => {
    if (automaticCurrency) {
      edit((value) => ({ ...value, currencyId: automaticCurrency }));
    }
  }, [automaticCurrency]);
  useEffect(() => {
    if (!draft.transfer || !metadata) return;
    const services: Record<string, string> = {};
    let method = "";
    for (const service of draft.transfer) {
      const exact = options.find(
        (option) =>
          option.offerId === service.offerId ||
          option.compatibleOfferIds?.includes(service.offerId) ||
          Boolean(
            service.serviceKey && option.serviceKey === service.serviceKey,
          ),
      );
      if (exact) {
        services[exact.offerId] = singleUnitPerOrder ? "1" : service.quantity;
        if (exact.role === "delivery") method = exact.receiptMethod ?? "";
      }
    }
    edit((value) => ({ ...value, services, method, transfer: null }));
  }, [
    draft.transfer,
    metadata?.offerId,
    JSON.stringify(options),
    singleUnitPerOrder,
  ]);

  useEffect(() => {
    if (
      !metadata ||
      !metadata.selectedServices ||
      draft.transfer ||
      !validNumbers ||
      quote.isFetching ||
      signature !== requestedSignature ||
      metadata.currencyId !== draft.currencyId ||
      metadata.quantity !== selection.quantity
    )
      return;
    const canonical = (id: string) =>
      metadata.serviceOptions.find(
        (option) =>
          option.offerId === id || option.compatibleOfferIds?.includes(id),
      );
    // Retained quote data must not replace an explicit edit made after that request.
    if (
      Object.entries(draft.services).some(([id, count]) => {
        const option = canonical(id);
        return (
          option &&
          !metadata.selectedServices?.some(
            (selected) =>
              canonical(selected.offerId)?.offerId === option.offerId &&
              selected.quantity === Number(count),
          )
        );
      })
    )
      return;
    const services = Object.fromEntries(
      metadata.selectedServices.flatMap((selected) => {
        const option = canonical(selected.offerId);
        if (!option) return [];
        // Additional services are selected by the buyer, never by a retained quote.
        if (
          option.role === "add-on" &&
          !Object.keys(draft.services).some(
            (id) => canonical(id)?.offerId === option.offerId,
          )
        )
          return [];
        return [[option.offerId, String(selected.quantity)]];
      }),
    );
    const method =
      metadata.serviceOptions.find(
        (option) =>
          option.role === "delivery" && services[option.offerId] !== undefined,
      )?.receiptMethod ?? "";
    if (
      JSON.stringify(services) !== JSON.stringify(draft.services) ||
      method !== draft.method
    )
      edit((current) => ({ ...current, services, method }));
  }, [
    metadata,
    signature,
    requestedSignature,
    draft.transfer,
    validNumbers,
    quote.isFetching,
  ]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const configuration = cartConfiguration;
    if (
      !configuration ||
      pending ||
      submitting.current ||
      (meteredOffer && !canBookMeteredOffer)
    )
      return;
    setError("");
    submitting.current = true;
    const submittedSignature = signature;
    const submittedIdentity = currentIdentity.current;
    try {
      const selection = {
        quantity: configuration.selection.quantity,
        billingModuleCurrencyId: configuration.selection.currencyId,
        destination: configuration.selection.destination,
        services: configuration.selection.services,
        expectedQuoteVersion: configuration.expectedQuoteVersion,
      };
      const offer = {
        productId: props.ecommerceModuleProduct.id,
        offerId: configuration.selection.offerId,
        storeId: configuration.storeId,
      };
      if (
        workQuery.data?.order &&
        (!usesServiceDiscussion ||
          continueConsultation ||
          startsServiceDiscussion)
      ) {
        const result = await add.mutateAsync({
          id: props.data.id,
          data: {
            ...offer,
            selection,
            operationKey: workKey(
              `add:${submittedIdentity}:${submittedSignature}`,
            ),
            consultationTaskId:
              consultation?.storeId === offer.storeId &&
              consultation.offerId === offer.offerId
                ? consultation.taskId
                : undefined,
          },
        });
        workRequest.current = undefined;
        if (submittedIdentity === currentIdentity.current) {
          if (continueConsultation || startsServiceDiscussion) {
            router.push(
              `/${props.language}/social/chats/${result.chatId}/threads/${result.threadId}`,
            );
            return;
          }
          setSelectionWork({
            identity: submittedIdentity,
            offerId: offer.offerId,
            view: result,
          });
        }
      } else {
        await createOrder.mutateAsync({
          id: props.data.id,
          data: { ...offer, ...selection },
        });
      }
      if (
        submittedIdentity === currentIdentity.current &&
        (!draftRef.current.offerId ||
          draftRef.current.offerId === configuration.selection.offerId) &&
        JSON.stringify(
          selectionOf(draftRef.current, configuration.selection.offerId),
        ) === submittedSignature
      )
        setAddedOfferId(configuration.selection.offerId);
    } catch (cause) {
      if (
        submittedIdentity !== currentIdentity.current ||
        (draftRef.current.offerId &&
          draftRef.current.offerId !== configuration.selection.offerId) ||
        JSON.stringify(
          selectionOf(draftRef.current, configuration.selection.offerId),
        ) !== submittedSignature
      )
        return;
      setError(
        cause instanceof Error
          ? cause.message
          : ru
            ? "Не удалось добавить товар."
            : "Could not add the product.",
      );
      if (
        cause instanceof Error &&
        /Conflict|409|Offer terms changed|Quote expired/i.test(cause.message)
      ) {
        await quote.refetch();
      }
    } finally {
      submitting.current = false;
    }
  }
  const currencyUnavailable = Boolean(
    currentQuote &&
    draft.currencyId &&
    draft.manualPriceSelection &&
    needsCurrency,
  );
  const priceScope =
    metadata?.offerId === selected?.id &&
    metadata?.currencyId === draft.currencyId &&
    metadata?.quantity === selection.quantity &&
    validNumbers;
  const productCharge = currentQuote?.charges.find(
    (charge) => charge.role === "product",
  );
  const subscription = props.ecommerceModuleProduct.type === "subscription";
  const intervalLabel = subscriptionIntervalLabel(
    currentQuote?.subscriptionInterval,
    props.language,
  );
  const priceLabel = subscription
    ? ru
      ? "Цена подписки"
      : "Subscription price"
    : ru
      ? "Цена за 1 шт."
      : "Unit price";
  const priceUnit = subscription
    ? intervalLabel || (ru ? "за период" : "per billing period")
    : ru
      ? "за 1 шт."
      : "per item";
  const changeService = useCallback(
    (offerId: string, checked: boolean) => {
      const option = options.find((option) => option.offerId === offerId);
      if (!option) return;
      edit((value) => {
        const services = { ...value.services };
        let method = value.method;
        if (option.role === "delivery") {
          if (checked)
            for (const other of options.filter(
              (other) => other.role === "delivery",
            ))
              delete services[other.offerId];
          method = checked ? (option.receiptMethod ?? "") : "";
        }
        if (checked) services[offerId] = "1";
        else delete services[offerId];
        return { ...value, services, method };
      });
    },
    [options],
  );
  const allOffersExcluded = Boolean(
    props.excludedOfferIds?.length && !offersQuery.isPending && !offers.length,
  );
  const hideWhenIdle =
    !newServiceOrder && Boolean(props.hideConfiguration || allOffersExcluded);
  useEffect(() => {
    if (
      addedOfferId &&
      (hideWhenIdle || props.excludedOfferIds?.includes(addedOfferId))
    ) {
      setAddedOfferId(undefined);
    }
  }, [addedOfferId, hideWhenIdle, props.excludedOfferIds]);
  useOfferPriceSelection(
    draft.manualPriceSelection && !hideWhenIdle && selected && draft.currencyId
      ? {
          productId: props.ecommerceModuleProduct.id,
          storeId: selected.storeId,
          offerId: selected.id,
          billingModuleCurrencyId: draft.currencyId,
        }
      : null,
  );

  return (
    <div
      data-module="rbac"
      data-model="subject"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("@container w-full min-w-0 space-y-4", props.className)}
    >
      {!hideWhenIdle ? (
        <form
          id={`${formId}-configuration`}
          onSubmit={submit}
          className={
            deposit
              ? "grid min-w-0 items-start gap-6 @4xl:grid-cols-12"
              : "space-y-3"
          }
          noValidate
        >
          <div
            className={
              deposit
                ? "min-w-0 space-y-4 rounded-2xl border border-border bg-card p-5 @4xl:col-span-7"
                : "space-y-3"
            }
          >
            {deposit && (
              <h2 className="text-xl font-semibold tracking-tight">
                {ru ? "Параметры пополнения" : "Deposit details"}
              </h2>
            )}
            <div
              className={
                deposit
                  ? "grid min-w-0 gap-4 @[480px]:grid-cols-2"
                  : "grid min-w-0 grid-cols-2 items-end gap-x-3 gap-y-2 @[420px]:grid-cols-[minmax(8rem,1fr)_minmax(5rem,1fr)_auto]"
              }
            >
              {singleUnitPerOrder ? (
                <p className="text-sm">
                  {ru ? "Количество — 1" : "Quantity · 1"}
                </p>
              ) : quantityPolicy || resolvedQuote ? (
                <QuantityInput
                  id={`${formId}-quantity`}
                  isDeposit={deposit}
                  errorId={!validNumbers ? formId + "-amount-error" : undefined}
                  label={
                    metadata?.productKind === "deposit"
                      ? ru
                        ? ["Сумма", symbol].filter(Boolean).join(", ")
                        : ["Deposit amount", currency?.slug?.toUpperCase()]
                            .filter(Boolean)
                            .join(", ")
                      : ru
                        ? "Количество"
                        : "Quantity"
                  }
                  contextLabel={productTitle}
                  decreaseLabel={`${ru ? "Уменьшить количество товара" : "Decrease product quantity"}: ${productTitle}`}
                  increaseLabel={`${ru ? "Увеличить количество товара" : "Increase product quantity"}: ${productTitle}`}
                  min={quantityBounds.min}
                  max={productQuantityMax}
                  value={draft.quantity}
                  onValueChange={(quantity) => {
                    edit((value) => ({ ...value, quantity }), true);
                  }}
                />
              ) : null}
              {!meteredOffer && (
                <div
                  className={
                    deposit
                      ? "grid min-w-0 gap-2 text-sm font-medium"
                      : "grid min-w-0 gap-1 text-xs font-medium"
                  }
                >
                  <label htmlFor={`${formId}-currency`}>
                    {ru ? "Валюта" : "Currency"}
                  </label>
                  <Select
                    ui="shadcn"
                    id={`${formId}-currency`}
                    className={deposit ? cn(input, "min-h-12") : input}
                    value={
                      currencyIds.includes(draft.currencyId)
                        ? draft.currencyId
                        : ""
                    }
                    disabled={!selected || !currencyIds.length}
                    placeholder={ru ? "Выберите валюту" : "Choose currency"}
                    options={currencyIds.map((id) => ({
                      value: id,
                      label:
                        currencies.data
                          ?.find((currency) => currency.id === id)
                          ?.slug?.toUpperCase() ||
                        (ru ? "Загружаем…" : "Loading…"),
                    }))}
                    onValueChange={(currencyId) =>
                      edit((value) => ({
                        ...value,
                        currencyId,
                        manualPriceSelection: true,
                      }))
                    }
                  />
                </div>
              )}
              {!meteredOffer && metadata?.productKind !== "deposit" && (
                <div className="col-span-2 flex min-w-0 flex-col items-end justify-center gap-0.5 text-right leading-tight @[420px]:col-span-1 @[420px]:min-h-12">
                  <output
                    aria-label={priceLabel}
                    className="min-w-0 break-words text-sm font-semibold tabular-nums"
                  >
                    {(() => {
                      const currentCharge =
                        productCharge &&
                        productCharge.offerId === selection.offerId &&
                        productCharge.quantity === selection.quantity;
                      const amount =
                        productCharge?.unitAmount !== undefined
                          ? productCharge.unitAmount
                          : productCharge?.quantity === 1
                            ? productCharge.amount
                            : undefined;
                      if (
                        currentCharge &&
                        amount !== null &&
                        amount !== undefined
                      ) {
                        return `${formatCurrencyAmount(amount, props.language)} ${symbol}`;
                      }
                      return quote.isFetching ||
                        signature !== requestedSignature
                        ? "…"
                        : "—";
                    })()}
                  </output>{" "}
                  <span className="whitespace-nowrap text-xs text-muted-foreground">
                    {priceUnit}
                  </span>
                </div>
              )}
            </div>
            <div
              className={
                deposit
                  ? "grid min-w-0 gap-2 text-sm font-medium"
                  : "grid gap-1 text-xs font-medium"
              }
            >
              <label htmlFor={`${formId}-store`}>
                {ru ? "Магазин" : "Store"}
              </label>
              <Select
                ui="shadcn"
                id={`${formId}-store`}
                className={deposit ? cn(input, "min-h-12") : input}
                value={selected?.id ?? ""}
                disabled={offersQuery.isPending}
                placeholder={ru ? "Выберите магазин" : "Choose a store"}
                options={offers.map((offer) => {
                  const store = stores.data?.find(
                    (store) => store.id === offer.storeId,
                  );
                  const name =
                    store?.title?.[props.language] ||
                    store?.title?.en ||
                    store?.slug ||
                    (ru ? "Магазин" : "Store");
                  return {
                    value: offer.id,
                    label:
                      offers.filter(
                        (candidate) => candidate.storeId === offer.storeId,
                      ).length > 1
                        ? `${name} · ${offer.sku}`
                        : name,
                  };
                })}
                onValueChange={(offerId) =>
                  edit((value) => ({
                    ...value,
                    offerId,
                    manualPriceSelection: true,
                    services: {},
                    transfer: [
                      ...Object.entries(value.services).map(
                        ([id, quantity]) => {
                          const option = options.find(
                            (option) => option.offerId === id,
                          );
                          return {
                            offerId: id,
                            serviceKey: option?.serviceKey,
                            quantity,
                          };
                        },
                      ),
                    ],
                  }))
                }
              />
            </div>
            {orderedOptions.length ? (
              <div className="space-y-3">
                {(["delivery", "add-on"] as const).map((role) => {
                  const groupOptions = orderedOptions.filter(
                    (option) => option.role === role,
                  );
                  if (!groupOptions.length) return null;
                  const mandatory = role === "delivery";
                  return (
                    <fieldset key={role} className="space-y-1.5">
                      <legend
                        id={formId + "-" + role + "-legend"}
                        className="mb-1 text-xs font-medium"
                      >
                        {role === "delivery"
                          ? ru
                            ? "Доставка"
                            : "Delivery"
                          : ru
                            ? "Дополнительные услуги"
                            : "Additional services"}
                      </legend>
                      <ServiceOptions
                        id={formId + "-" + role + "-options"}
                        labelId={formId + "-" + role + "-legend"}
                        selectionName={formId + "-fulfillment"}
                        multiple={role === "add-on"}
                        required={mandatory}
                        value={
                          options.find(
                            (option) =>
                              option.role === "delivery" &&
                              draft.services[option.offerId] !== undefined,
                          )?.offerId ?? ""
                        }
                        onValueChange={(offerId) =>
                          changeService(offerId, true)
                        }
                      >
                        {groupOptions.map((option) => {
                          const id = `${formId}-${option.offerId}`;
                          const checked =
                            draft.services[option.offerId] !== undefined;
                          const charge = currentQuote?.charges.find(
                            (charge) =>
                              charge.offerId === option.offerId &&
                              charge.quantity ===
                                Number(draft.services[option.offerId]),
                          );
                          const serverOption = metadata?.serviceOptions.find(
                            (item) => item.offerId === option.offerId,
                          );
                          const preview = priceScope
                            ? serverOption?.pricePreview
                            : undefined;
                          const tariff =
                            metadata?.currencyId === draft.currencyId
                              ? serverOption?.deliveryTariff
                              : undefined;
                          const amount =
                            charge?.amount ??
                            preview?.amount ??
                            (option.receiptMethod === "shipping" &&
                            tariff?.basis === "fixed"
                              ? tariff.fixedAmount
                              : undefined);
                          return (
                            <ServiceCard
                              key={option.offerId}
                              id={id}
                              language={props.language}
                              option={option}
                              checked={checked}
                              amount={amount}
                              from={!charge && preview?.kind === "from"}
                              currencySymbol={symbol}
                              tariff={tariff}
                              distanceKm={charge?.inputs?.distance_km}
                              pending={
                                Boolean(quote.isFetching) ||
                                signature !== requestedSignature
                              }
                              onCheckedChange={changeService}
                            >
                              {option.receiptMethod === "shipping" ||
                              (option.role === "add-on" &&
                                !singleUnitPerOrder) ? (
                                <div className="space-y-3 px-3 pb-3">
                                  {option.receiptMethod === "shipping" ? (
                                    <DeliveryAddress
                                      id={`${id}-address`}
                                      label={
                                        ru
                                          ? "Адрес доставки"
                                          : "Delivery address"
                                      }
                                      value={draft.address}
                                      offerId={option.offerId}
                                      language={props.language}
                                      className={input}
                                      onChange={(address, selected) =>
                                        edit(
                                          (value) => ({ ...value, address }),
                                          !selected,
                                        )
                                      }
                                    />
                                  ) : null}
                                  {option.role === "add-on" &&
                                  !singleUnitPerOrder ? (
                                    <QuantityInput
                                      id={`${id}-quantity`}
                                      label={
                                        ru
                                          ? "Количество единиц услуги"
                                          : "Service quantity"
                                      }
                                      contextLabel={`${option.titles?.[props.language] || option.title || option.productId} · ${productTitle}`}
                                      decreaseLabel={`${ru ? "Уменьшить количество услуги" : "Decrease service quantity"}: ${option.titles?.[props.language] || option.title || option.productId} (${productTitle})`}
                                      increaseLabel={`${ru ? "Увеличить количество услуги" : "Increase service quantity"}: ${option.titles?.[props.language] || option.title || option.productId} (${productTitle})`}
                                      min={quantityBounds.min}
                                      max={Math.max(
                                        0,
                                        Math.min(
                                          Number.isSafeInteger(
                                            selection.quantity,
                                          )
                                            ? selection.quantity
                                            : 0,
                                          charge?.availableQuantity ??
                                            metadata?.charges.find(
                                              (item) =>
                                                item.offerId === option.offerId,
                                            )?.availableQuantity ??
                                            quantityBounds.max,
                                        ),
                                      )}
                                      value={draft.services[option.offerId]}
                                      onValueChange={(quantity) => {
                                        edit(
                                          (value) => ({
                                            ...value,
                                            services: {
                                              ...value.services,
                                              [option.offerId]: quantity,
                                            },
                                          }),
                                          true,
                                        );
                                      }}
                                    />
                                  ) : null}
                                </div>
                              ) : null}
                            </ServiceCard>
                          );
                        })}
                      </ServiceOptions>
                    </fieldset>
                  );
                })}
              </div>
            ) : null}
            {!validNumbers ? (
              <p
                role="alert"
                id={formId + "-amount-error"}
                className="text-sm text-destructive"
              >
                {servicesExceedProduct
                  ? ru
                    ? "Количество услуги не может превышать количество товара."
                    : "Service quantity cannot exceed product quantity."
                  : metadata?.productKind === "deposit"
                    ? ru
                      ? "Введите сумму больше нуля. После запятой можно указать до двух цифр."
                      : "Enter a positive amount with up to two decimal places."
                    : ru
                      ? "Укажите целое положительное количество."
                      : "Enter a positive whole quantity."}
              </p>
            ) : null}
            {currencyUnavailable ? (
              <p role="alert" className="text-xs text-destructive">
                {ru
                  ? "Выбранная валюта недоступна. Выберите другую валюту."
                  : "The selected currency is unavailable. Choose another currency."}
              </p>
            ) : null}
            {offersQuery.isError || quote.isError ? (
              <div className="space-y-2">
                <p role="alert" className="text-xs text-destructive">
                  {ru
                    ? "Не удалось загрузить предложения."
                    : "Could not load offers."}
                </p>
                <button
                  type="button"
                  className="min-h-11 text-sm underline"
                  onClick={() => {
                    void offersQuery.refetch();
                    void quote.refetch();
                  }}
                >
                  {ru ? "Повторить загрузку" : "Retry loading"}
                </button>
              </div>
            ) : null}
            {!offersQuery.isPending && !offers.length ? (
              <p className="text-sm text-muted-foreground">
                {ru ? "Нет доступных предложений." : "No available offers."}
              </p>
            ) : null}
          </div>
          <div
            className={
              deposit
                ? "min-w-0 space-y-4 rounded-2xl border border-border bg-card p-5 @4xl:col-span-5"
                : "space-y-3"
            }
          >
            {meteredOffer ? (
              <div className="space-y-2">
                {workTariff?.rates.length ? (
                  <WorkTokenTariff
                    tariff={workTariff}
                    language={props.language}
                  />
                ) : (
                  <p role="status" className="text-sm text-muted-foreground">
                    {workQuery.isPending
                      ? pendingRateText
                      : unavailableRateText}
                  </p>
                )}
                {workTariff?.rates.length ? (
                  <p className="text-sm text-muted-foreground">
                    {workQuery.data?.ongoingChat
                      ? ru
                        ? "Бессрочный диалог с ИИ. С вашего USD-кошелька спишется стоимость токенов и операций для ответа. Вы можете вернуться в чат заказа после любой паузы."
                        : "Ongoing AI chat. Your USD wallet pays for the tokens and operations used to answer you. Return to the order chat whenever you like."
                      : ru
                        ? "После оформления опишите задачу в чате заказа. Стоимость работы спишется с вашего USD-кошелька по фактическим затратам и условиям заказа."
                        : "Describe your task in the order chat. Your USD wallet is charged for actual usage under the terms of your order."}
                  </p>
                ) : null}
              </div>
            ) : (
              <section
                aria-label={ru ? "Расчёт" : "Receipt"}
                aria-busy={quote.isFetching || signature !== requestedSignature}
                className={
                  deposit
                    ? "space-y-4"
                    : "space-y-2 rounded-xl border border-border bg-card p-3"
                }
              >
                {deposit ? (
                  <h2 className="text-xl font-semibold tracking-tight">
                    {ru ? "Расчёт" : "Summary"}
                  </h2>
                ) : (
                  <h3 className="text-sm font-semibold">
                    {ru ? "Расчёт" : "Receipt"}
                  </h3>
                )}
                {quote.isFetching || signature !== requestedSignature ? (
                  <p role="status" className="text-xs text-muted-foreground">
                    {ru ? "Рассчитываем…" : "Calculating…"}
                  </p>
                ) : null}
                {currentQuote?.issues
                  .filter(
                    (issue) =>
                      !incompleteCodes.has(issue.code) &&
                      !(
                        needsCurrency &&
                        issue.code === "unavailable" &&
                        issue.offerId === selected?.id
                      ),
                  )
                  .map((issue) => (
                    <p
                      key={`${issue.offerId}-${issue.code}`}
                      role="alert"
                      className="text-xs text-destructive"
                    >
                      {ru && issue.code === "delivery_required"
                        ? "Для выбранных условий заказа нет доступного способа получения."
                        : ru &&
                            issue.code === "unavailable" &&
                            issue.offerId === selected?.id &&
                            !currencyIds.length
                          ? "Для выбранных условий заказа нет доступной цены."
                          : issue.message}
                    </p>
                  ))}
                <dl
                  aria-live={deposit ? "polite" : undefined}
                  className={
                    deposit ? "space-y-4 text-sm" : "space-y-1 text-xs"
                  }
                >
                  {currentQuote?.charges.map((charge) => (
                    <div
                      key={charge.offerId}
                      className="flex justify-between gap-3"
                    >
                      <dt>
                        {charge.role === "product"
                          ? props.ecommerceModuleProduct.title?.[
                              props.language
                            ] ||
                            props.ecommerceModuleProduct.title?.en ||
                            (ru ? "Товар" : "Product")
                          : options.find(
                              (option) => option.offerId === charge.offerId,
                            )?.titles?.[props.language] ||
                            options.find(
                              (option) => option.offerId === charge.offerId,
                            )?.title ||
                            (ru ? "Услуга" : "Service")}{" "}
                        {!(
                          currentQuote.productKind === "deposit" &&
                          charge.role === "product"
                        ) && <>× {charge.quantity}</>}
                      </dt>
                      <dd
                        className={
                          deposit
                            ? "min-w-0 text-end font-medium tabular-nums [overflow-wrap:anywhere]"
                            : "shrink-0 tabular-nums"
                        }
                      >
                        {formatCurrencyAmount(charge.amount, props.language)}{" "}
                        {symbol}
                      </dd>
                    </div>
                  ))}
                  <div
                    className={
                      deposit
                        ? "flex flex-wrap items-baseline justify-between gap-2 border-t border-border pt-4 font-medium"
                        : "flex justify-between gap-3 border-t border-border pt-2 font-semibold"
                    }
                  >
                    <dt>{ru ? "Итого" : "Total"}</dt>
                    <dd
                      className={
                        deposit
                          ? "ms-auto min-w-0 text-end text-2xl font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere]"
                          : "shrink-0 tabular-nums"
                      }
                    >
                      {paymentReady &&
                      currentQuote?.amount !== null &&
                      currentQuote?.amount !== undefined
                        ? `${formatCurrencyAmount(currentQuote.amount, props.language)} ${symbol}`
                        : quote.isFetching || signature !== requestedSignature
                          ? "…"
                          : ru
                            ? "Нужен выбор"
                            : "Selection needed"}
                    </dd>
                  </div>
                </dl>
              </section>
            )}
            {ready &&
            currentQuote?.issues.some((issue) =>
              incompleteCodes.has(issue.code),
            ) ? (
              <p className="text-xs text-muted-foreground">
                {ru
                  ? "Получение, адрес и услуги можно уточнить в корзине. Для оплаты завершите выбор."
                  : "You can finish fulfillment, address and services in the cart. Complete the selection before payment."}
              </p>
            ) : null}
            {!bookingBlocked && (
              <Button
                type="submit"
                variant="primary"
                disabled={
                  pending || !ready || (meteredOffer && !canBookMeteredOffer)
                }
                className="min-h-11 w-full rounded-xl"
              >
                {continueConsultation
                  ? ru
                    ? "Перейти в чат заказа"
                    : "Go to order chat"
                  : pending
                    ? ru
                      ? "Добавляем…"
                      : "Adding…"
                    : startsServiceDiscussion ||
                        (meteredOffer && props.openServiceDiscussionOnSubmit)
                      ? ru
                        ? "Заказать и открыть чат"
                        : "Book and open chat"
                      : ru
                        ? "Добавить в корзину"
                        : "Add to cart"}
              </Button>
            )}
            {!bookingBlocked &&
              workQuery.data?.workPaymentMode === "fixed-result" && (
                <p className="text-xs text-muted-foreground">
                  {ru
                    ? "Черновик и счёт придут в чат заказа."
                    : "The draft and invoice will appear in the order chat."}
                </p>
              )}
            {addedOfferId ? (
              <p role="status" className="text-xs text-muted-foreground">
                {ru ? "Товар в корзине." : "Added to your cart."}
              </p>
            ) : null}
          </div>
        </form>
      ) : null}
      {workQuery.data?.consultation && (
        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full rounded-xl"
          disabled={pending}
          onClick={() => void ask()}
        >
          {ru ? "Задать вопрос" : "Ask a question"}
        </Button>
      )}
      {openedQuestion?.identity === identity && (
        <a
          href={openedQuestion.href}
          className="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
        >
          {ru ? "Открыть консультацию" : "Open the question"}
        </a>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {serviceUnavailable && (
        <p role="status" className="text-sm text-muted-foreground">
          {workFundingRequired
            ? ru
              ? "Магазин пока не подключил оплату работы исполнителя в USD. Заказ временно недоступен."
              : "The store has not set up USD payments to the agent yet. Booking is temporarily unavailable."
            : ru
              ? "Услуга сейчас недоступна для заказа."
              : "This service is currently unavailable to book."}
        </p>
      )}
      {work && !props.hideConfiguration && (
        <Link
          className="inline-flex min-h-11 items-center underline"
          href={`/${props.language}/social/chats/${work.chatId}/threads/${work.threadId}`}
        >
          {ru ? "Открыть обсуждение" : "Open discussion"}
        </Link>
      )}
      {!bookingBlocked &&
        !usesServiceDiscussion &&
        !meteredOffer &&
        props.checkoutSlot?.(configuration, {
          refreshQuote: () => quote.refetch(),
          hideWhenIdle,
        })}
    </div>
  );
}
