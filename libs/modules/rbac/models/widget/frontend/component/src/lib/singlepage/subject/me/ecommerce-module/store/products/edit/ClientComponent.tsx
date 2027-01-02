"use client";

import { StoreFormSkeleton, StoreFieldsSkeleton } from "../../Skeleton";
import { storeMembership } from "../../store-membership";
import { variant as widgetVariant } from "./interface";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type {
  IStoreProductDetail,
  IStoreProductOffer,
  IStoreProductPrice,
  IStoreProductUpdate,
} from "@sps/rbac/models/subject/sdk/model";
import {
  settingsFormStyles,
  Button,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@sps/shared-ui-shadcn";
import { Select } from "@sps/ui-adapter";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { hasStatus } from "../../../../../../subject-me-crm-module-store-workspace/view-model";
import { storeProductHref } from "../../paths";
import { StoreSection } from "../../StoreSection";
import { StoreSectionStatus } from "../../StoreSectionStatus";
import type { IProductPageProps } from "../interface";
import { ProductStatus } from "../ProductStatus";
import {
  priceIdentifier,
  productName,
  storeOfferIsClosed,
} from "../view-model";
import {
  newPriceChanges,
  priceChanges,
  PriceFields,
  storeOfferBillingMode,
  storeOfferOptions,
  type INewPriceDraft,
} from "./PriceFields";
import { ProductOfferPayment } from "./ProductOfferPayment";
import { BankOfferEditor } from "../../wallets/BankOfferEditor";
import { currencyPrecision } from "@sps/billing/models/currency/sdk/model";
import { ProductPriceFormula } from "./ProductPriceFormula";
import { ProductRelations } from "./ProductRelations";
import {
  ProductTranslations,
  translationChanges,
  type TProductTranslations,
} from "./ProductTranslations";

interface IProductEditFormProps {
  canManageBank?: boolean;
  subjectId: string;
  storeId: string;
  storeSlug: string;
  language: string;
  data: IStoreProductDetail;
  reload: () => Promise<IStoreProductDetail | undefined>;
}

interface IOfferDraft {
  base: IStoreProductOffer;
  values: Record<string, string>;
  newValues: INewPriceDraft[];
  plannedCurrencies: Record<string, string>;
  removed: ReadonlyMap<string, string>;
}

interface ITranslationDraft {
  base: IStoreProductDetail["product"];
  values: TProductTranslations;
}

const emptyPriceRow: INewPriceDraft[] = [
  { key: 0, currencyId: "", amount: "" },
];

function offerPriceChanges(draft: IOfferDraft) {
  const { base, newValues, plannedCurrencies, removed, values } = draft;
  const prices = priceChanges(
    base.prices.filter((price) => {
      const key = priceIdentifier(price);
      return !removed.has(key) && !plannedCurrencies[key];
    }),
    values,
  );
  const newPrices = newPriceChanges(newValues, base.prices);
  const removedPrices = base.prices.flatMap((price) => {
    const key = priceIdentifier(price);
    const currencyId = plannedCurrencies[key];
    if (!price.editable || (!removed.has(key) && !currencyId)) return [];
    if (currencyId && !removed.has(key)) {
      newPrices.push({
        currencyId,
        amount: (values[key] ?? price.amount).trim().replace(",", "."),
      });
    }
    return [
      {
        attributeId: price.attributeId,
        currencyId: price.currencyId,
        expectedAmount: removed.get(key) ?? price.amount,
      },
    ];
  });
  return { prices, newPrices, removedPrices };
}

function hasPendingCurrency({ base, newValues }: IOfferDraft) {
  return newValues.some(
    ({ currencyId, amount }) =>
      !currencyId &&
      (base.prices.length > 0 || newValues.length > 1 || Boolean(amount)),
  );
}

function hasOfferDraft(draft: IOfferDraft) {
  const { prices, newPrices, removedPrices } = offerPriceChanges(draft);
  return (
    prices.length > 0 ||
    newPrices.length > 0 ||
    removedPrices.length > 0 ||
    hasPendingCurrency(draft)
  );
}

function rebaseOfferDraft(
  draft: IOfferDraft,
  base: IStoreProductOffer,
  currencyOptions: NonNullable<
    IStoreProductDetail["relations"]
  >["currencyOptions"] = [],
) {
  const values: IOfferDraft["values"] = {};
  const plannedCurrencies: IOfferDraft["plannedCurrencies"] = {};
  const removed = new Map<string, string>();
  const currentCurrencies = new Set(
    base.prices.map(({ currencyId }) => currencyId),
  );
  let needsReview = false;
  const newValues = draft.newValues.map((row) => {
    if (!currentCurrencies.has(row.currencyId)) return row;
    needsReview = true;
    return { ...row, currencyId: "" };
  });
  let nextKey = Math.max(-1, ...newValues.map(({ key }) => key)) + 1;

  for (const original of draft.base.prices) {
    const originalKey = priceIdentifier(original);
    const amount = draft.values[originalKey];
    const replacement = draft.plannedCurrencies[originalKey];
    const deleting = draft.removed.has(originalKey);
    const amountChanged =
      amount !== undefined &&
      amount.trim().replace(",", ".") !== original.amount;
    if (!amountChanged && !replacement && !deleting) continue;

    const matches = base.prices.filter(
      ({ currencyId }) => currencyId === original.currencyId,
    );
    if (matches.length === 1 && matches[0].editable) {
      const currentKey = priceIdentifier(matches[0]);
      if (deleting) {
        removed.set(currentKey, matches[0].amount);
        if (draft.removed.get(originalKey) !== matches[0].amount)
          needsReview = true;
      } else if (replacement) {
        plannedCurrencies[currentKey] = replacement;
        values[currentKey] = amount ?? original.amount;
      } else if (amount !== undefined) {
        values[currentKey] = amount;
      }
      continue;
    }

    if (deleting && !matches.length) continue;
    needsReview = true;
    if (!deleting) {
      const currencyId = replacement ?? original.currencyId;
      const available =
        currencyOptions.some(({ id }) => id === currencyId) &&
        !currentCurrencies.has(currencyId) &&
        !newValues.some((row) => row.currencyId === currencyId);
      newValues.push({
        key: nextKey++,
        currencyId: available ? currencyId : "",
        amount: amount ?? original.amount,
      });
    }
  }

  return {
    draft: { base, values, newValues, plannedCurrencies, removed },
    needsReview,
  };
}

function missingFormulaPrice(draft: IOfferDraft | undefined) {
  const currencyId = draft?.base.workCurrencyId;
  if (!draft || !currencyId) return false;
  const { prices, newPrices, removedPrices } = offerPriceChanges(draft);
  const amount =
    newPrices.find((price) => price.currencyId === currencyId)?.amount ??
    prices.find((price) => price.currencyId === currencyId)?.amount ??
    (removedPrices.some((price) => price.currencyId === currencyId)
      ? undefined
      : draft.base.prices.find((price) => price.currencyId === currencyId)
          ?.amount);
  return !/^0(?:\.0+)?$/.test(amount ?? "");
}

function ProductTariff(
  props: Pick<
    IProductEditFormProps,
    "subjectId" | "storeId" | "language" | "canManageBank"
  > & {
    productId: string;
    offerId?: string;
    offerPrices?: IStoreProductOffer["prices"];
    metered?: boolean;
    editableOfferId?: string;
    priceFormula: IStoreProductDetail["priceFormula"];
    onRefresh: IProductEditFormProps["reload"];
    onFormulaDirtyChange: (dirty: boolean) => void;
    onPaymentDirtyChange: (dirty: boolean) => void;
  },
) {
  const catalog = subjectApi.ecommerceModuleCatalogContext({
    id: props.subjectId,
  });
  const context = hasStatus(catalog.error, 401, 403) ? undefined : catalog.data;
  const ru = props.language === "ru";
  const offer = context?.offers.find(
    (item) =>
      item.id === props.editableOfferId &&
      item.storeId === props.storeId &&
      item.productId === props.productId,
  );
  return (
    <div
      data-module="ecommerce"
      data-relation={props.offerId ? "stores-to-products" : undefined}
      data-id={props.offerId}
      data-variant={widgetVariant}
      className={`${settingsFormStyles.panel} grid gap-5`}
    >
      {props.priceFormula &&
        (!offer || (!props.metered && !offer.settings.workPaymentMode)) && (
          <ProductPriceFormula
            subjectId={props.subjectId}
            storeId={props.storeId}
            productId={props.productId}
            offerId={props.offerId}
            priceFormula={props.priceFormula}
            language={props.language}
            context={context}
            onRefresh={props.onRefresh}
            onDirtyChange={props.onFormulaDirtyChange}
          />
        )}
      {props.canManageBank && offer && context && (
        <BankOfferEditor
          subjectId={props.subjectId}
          storeId={props.storeId}
          language={props.language}
          offer={offer}
          currencies={context.currencies.map((c) => ({
            id: c.id,
            code: c.slug.toUpperCase(),
            title: c.title,
            precision: currencyPrecision(c),
          }))}
        />
      )}
      {offer && context && (
        <ProductOfferPayment
          key={offer.id}
          subjectId={props.subjectId}
          storeId={props.storeId}
          productId={props.productId}
          language={props.language}
          offer={offer}
          prices={props.offerPrices ?? []}
          priceFormula={props.priceFormula}
          context={context}
          onDirtyChange={props.onPaymentDirtyChange}
          onRefresh={async () => {
            await catalog.refetch();
            await props.onRefresh();
          }}
        />
      )}
      {props.editableOfferId &&
        !context &&
        (catalog.isPending ? (
          <StoreFieldsSkeleton language={props.language} />
        ) : (
          <p role="alert" className="text-sm">
            {ru
              ? "Не удалось загрузить условия оплаты."
              : "Could not load payment terms."}
          </p>
        ))}
    </div>
  );
}

function ProductEditForm({
  canManageBank,
  subjectId,
  storeId,
  storeSlug,
  language,
  data,
  reload,
}: IProductEditFormProps) {
  const ru = language === "ru";
  const update = subjectApi.ecommerceModuleStoreFindByIdProductFindByIdUpdate();
  const [tab, setTab] = useState("details");
  const [tariffVisited, setTariffVisited] = useState(false);
  const [formulaDirty, setFormulaDirty] = useState(false);
  const [paymentDirty, setPaymentDirty] = useState(false);
  const [relationsBusy, setRelationsBusy] = useState(false);
  const [translationDraft, setTranslationDraft] = useState<ITranslationDraft>();
  const [selectedOfferId, setSelectedOfferId] = useState<string>();
  const [offerDrafts, setOfferDrafts] = useState<Record<string, IOfferDraft>>(
    {},
  );
  const titleInput = useRef<HTMLInputElement>(null);
  const [workflowDraft, setWorkflowDraft] = useState<{
    funnelId: string;
    expectedFunnelId: string | null;
  }>();
  const [saved, setSaved] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const [priceRefresh, setPriceRefresh] = useState<"review" | "unavailable">();
  const [validateTitle, setValidateTitle] = useState(false);
  const product = translationDraft?.base ?? data.product;
  const translations = translationDraft?.values ?? {};
  const { offers } = data;
  const openOffers = offers.filter(
    (candidate) => !storeOfferIsClosed(candidate),
  );
  const standardOffers = openOffers.filter(
    ({ variant }) => variant === "default",
  );
  const offer =
    offers.find(({ id }) => id === selectedOfferId) ??
    standardOffers.find(({ editable }) => editable) ??
    standardOffers[0] ??
    openOffers.find(({ editable }) => editable) ??
    openOffers[0] ??
    offers.find(({ editable }) => editable) ??
    offers[0];
  const offerDraft = offer?.editable ? offerDrafts[offer.id] : undefined;
  const editablePaymentOfferId =
    product.kind === "service" && product.type === "one_off" && offer?.editable
      ? offer.id
      : undefined;
  const priceFormula = offer?.priceFormula;
  const hasTariff = Boolean(priceFormula || editablePaymentOfferId);
  const localizedChanges = data.canEditProduct
    ? translationChanges(product, translations)
    : {};
  const localizedChanged = Object.keys(localizedChanges).length > 0;
  const changedTitles = Object.entries(localizedChanges).flatMap(
    ([locale, { title }]) =>
      title === undefined ? [] : [[locale, title] as const],
  );
  const missingTitle =
    changedTitles.length > 0 &&
    !Object.values({
      ...product.title,
      ...Object.fromEntries(changedTitles),
    }).some((title) => title?.trim());
  const pendingCurrency = offerDraft && hasPendingCurrency(offerDraft);
  const formulaPriceMissing = missingFormulaPrice(offerDraft);
  const billingMode = offer && storeOfferBillingMode(offer);
  const lockedCurrencyId = offer?.workCurrencyId;
  const duplicateCurrency =
    offerDraft &&
    Object.entries(offerDraft.plannedCurrencies).some(
      ([key, currencyId]) =>
        !offerDraft.removed.has(key) &&
        offerDraft.base.prices.some((price) => price.currencyId === currencyId),
    );
  const invalidOffer =
    pendingCurrency || duplicateCurrency || formulaPriceMissing;
  const dirty =
    localizedChanged || Boolean(offerDraft) || Boolean(workflowDraft);
  const hasUnsavedChanges =
    Boolean(workflowDraft) ||
    localizedChanged ||
    Object.keys(offerDrafts).length > 0 ||
    (hasTariff && (formulaDirty || paymentDirty));
  const catalogCurrencies = data.relations?.currencyOptions;
  const conflict = hasStatus(update.error, 409);
  const offerTitle = ru ? "Предложение магазина" : "Store offer";
  const offerOptions = storeOfferOptions(offers, language, catalogCurrencies);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsavedChanges]);

  function selectTab(value: string) {
    if (value === "tariff") setTariffVisited(true);
    setTab(value);
  }

  const updateOfferDraft = useCallback(
    (change: (draft: IOfferDraft) => IOfferDraft) => {
      if (!offer?.editable) return;
      setSaved(false);
      setOfferDrafts((previous) => {
        const { [offer.id]: current, ...others } = previous;
        const next = change(
          current ?? {
            base: offer,
            values: {},
            newValues: offer.prices.length ? [] : emptyPriceRow,
            plannedCurrencies: {},
            removed: new Map(),
          },
        );
        return hasOfferDraft(next) ? { ...others, [offer.id]: next } : others;
      });
    },
    [offer],
  );

  const changeAmount = useCallback(
    (key: string, value: string) => {
      updateOfferDraft((draft) => ({
        ...draft,
        values: { ...draft.values, [key]: value },
      }));
    },
    [updateOfferDraft],
  );

  const changeCurrency = useCallback(
    (key: string, currencyId: string) => {
      updateOfferDraft((draft) => {
        const { [key]: _previous, ...plannedCurrencies } =
          draft.plannedCurrencies;
        const original = draft.base.prices.find(
          (price) => priceIdentifier(price) === key,
        );
        if (original?.currencyId !== currencyId)
          plannedCurrencies[key] = currencyId;
        return { ...draft, plannedCurrencies };
      });
    },
    [updateOfferDraft],
  );

  const changeNewPrices = useCallback(
    (newValues: INewPriceDraft[]) => {
      updateOfferDraft((draft) => ({ ...draft, newValues }));
    },
    [updateOfferDraft],
  );

  const removePrice = useCallback(
    (price: IStoreProductPrice) => {
      if (price.currencyId === lockedCurrencyId) return;
      updateOfferDraft((draft) => ({
        ...draft,
        removed: new Map(draft.removed).set(
          priceIdentifier(price),
          price.amount,
        ),
      }));
    },
    [lockedCurrencyId, updateOfferDraft],
  );

  const restorePrice = useCallback(
    (key: string) => {
      updateOfferDraft((draft) => {
        const removed = new Map(draft.removed);
        removed.delete(key);
        return { ...draft, removed };
      });
    },
    [updateOfferDraft],
  );

  function selectOffer(id: string) {
    setSelectedOfferId(id);
    setSaved(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dirty || update.isPending || refreshing || conflict || invalidOffer)
      return;
    if (missingTitle) {
      setValidateTitle(true);
      titleInput.current?.focus();
      return;
    }
    const changes: IStoreProductUpdate = {};
    if (workflowDraft) changes.workflow = workflowDraft;
    if (localizedChanged) {
      changes.translations = {
        expectedUpdatedAt: product.updatedAt,
        entries: localizedChanges,
      };
    }
    if (offerDraft && offer) {
      const { prices, newPrices, removedPrices } =
        offerPriceChanges(offerDraft);
      changes.language = language;
      changes.offer = {
        id: offer.id,
        prices,
        ...(newPrices.length && { newPrices }),
        ...(removedPrices.length && { removedPrices }),
      };
    }
    update.mutate(
      {
        id: subjectId,
        ecommerceModuleStoreId: storeId,
        ecommerceModuleProductId: product.id,
        data: changes,
      },
      {
        onSuccess() {
          if (changes.workflow) setWorkflowDraft(undefined);
          if (localizedChanged) {
            setTranslationDraft(undefined);
            setValidateTitle(false);
          }
          if (changes.offer) {
            const { id } = changes.offer;
            setOfferDrafts(({ [id]: _saved, ...others }) => others);
          }
          setRefreshError(false);
          setPriceRefresh(undefined);
          setSaved(true);
        },
      },
    );
  }

  async function refresh() {
    setRefreshing(true);
    setRefreshError(false);
    try {
      const latest = await reload();
      if (!latest) {
        setRefreshError(true);
        return;
      }
      if (latest.workflow && workflowDraft) {
        const id = latest.workflow.funnelId;
        setWorkflowDraft(
          id === workflowDraft.funnelId
            ? undefined
            : { ...workflowDraft, expectedFunnelId: id },
        );
      }
      const translations = translationChanges(latest.product, localizedChanges);
      setTranslationDraft(
        Object.keys(translations).length
          ? { base: latest.product, values: translations }
          : undefined,
      );
      if (offer && offerDraft) {
        const current = latest.offers.find(({ id }) => id === offer.id);
        if (!current?.editable) {
          setPriceRefresh("unavailable");
        } else {
          const { draft, needsReview } = rebaseOfferDraft(
            offerDraft,
            current,
            latest.relations?.currencyOptions,
          );
          setPriceRefresh(needsReview ? "review" : undefined);
          setOfferDrafts(({ [offer.id]: _previous, ...others }) =>
            hasOfferDraft(draft) ? { ...others, [offer.id]: draft } : others,
          );
        }
      }
      update.reset();
    } catch {
      setRefreshError(true);
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div
      data-module="ecommerce"
      data-model="product"
      data-id={product.id}
      data-variant={widgetVariant}
      className="grid w-full min-w-0 gap-4"
    >
      <Tabs value={tab} onValueChange={selectTab} className="min-w-0">
        <header
          className={`${settingsFormStyles.panel} grid justify-items-start gap-3`}
        >
          <h1 className="text-2xl font-semibold tracking-tight">
            {ru ? "Редактирование товара" : "Edit product"}
          </h1>
          <Link
            href={storeProductHref(language, storeSlug, product.id)}
            className="w-fit break-words text-sm text-muted-foreground underline underline-offset-4"
          >
            {productName(data.product, language)}
          </Link>

          {(data.relations || hasTariff) && (
            <TabsList
              aria-label={
                ru ? "Разделы редактирования" : "Product editor sections"
              }
              className="h-auto max-w-full flex-wrap justify-start"
            >
              <TabsTrigger value="details" disabled={relationsBusy}>
                {ru ? "Карточка и цены" : "Details and prices"}
              </TabsTrigger>
              {hasTariff && (
                <TabsTrigger
                  value="tariff"
                  disabled={relationsBusy || update.isPending}
                >
                  {ru ? "Тариф" : "Pricing formula"}
                </TabsTrigger>
              )}
              {data.relations && (
                <TabsTrigger
                  value="relations"
                  disabled={update.isPending || refreshing}
                >
                  {ru ? "Связи" : "Relations"}
                </TabsTrigger>
              )}
            </TabsList>
          )}
        </header>
        <TabsContent
          value="details"
          forceMount
          hidden={tab !== "details"}
          className="mt-4"
        >
          <form onSubmit={submit} className="grid min-w-0 gap-4">
            {data.workflow && (
              <label className="grid gap-2 text-sm font-medium">
                {ru ? "Воронка услуги" : "Service funnel"}
                <Select
                  ui="shadcn"
                  disabled={update.isPending || refreshing}
                  placeholder={ru ? "Выберите воронку" : "Choose a funnel"}
                  value={
                    workflowDraft?.funnelId ?? data.workflow.funnelId ?? ""
                  }
                  options={data.workflow.options.map(({ id, title }) => ({
                    value: id,
                    label: title,
                  }))}
                  onValueChange={(funnelId) => {
                    const expectedFunnelId = data.workflow!.funnelId;
                    setWorkflowDraft(
                      funnelId === expectedFunnelId
                        ? undefined
                        : { funnelId, expectedFunnelId },
                    );
                    setSaved(false);
                  }}
                />
              </label>
            )}
            <fieldset
              disabled={update.isPending || refreshing}
              className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]"
            >
              {data.canEditProduct ? (
                <ProductTranslations
                  disabled={update.isPending || refreshing}
                  product={product}
                  language={language}
                  drafts={translations}
                  titleError={validateTitle && missingTitle}
                  titleInputRef={titleInput}
                  onChange={(locale, field, value) => {
                    setSaved(false);
                    setTranslationDraft((previous) => {
                      const base = previous?.base ?? data.product;
                      const { [locale]: current, ...values } =
                        previous?.values ?? {};
                      const { [field]: _previous, ...entry } = current ?? {};
                      if (value !== (base[field]?.[locale] ?? ""))
                        entry[field] = value;
                      if (Object.keys(entry).length) values[locale] = entry;
                      return Object.keys(values).length
                        ? { base, values }
                        : undefined;
                    });
                  }}
                />
              ) : (
                <p className="text-sm text-muted-foreground">
                  {ru
                    ? "Владельцы магазина могут редактировать название и описание товара."
                    : "Store owners can edit the product name and description."}
                </p>
              )}
              {offer && (
                <section
                  data-module="ecommerce"
                  data-relation="stores-to-products"
                  data-id={offer.id}
                  data-variant={widgetVariant}
                  className={`${settingsFormStyles.panel} grid gap-5`}
                  aria-labelledby="edit-offer-title"
                >
                  <h2
                    id="edit-offer-title"
                    className={settingsFormStyles.title}
                  >
                    {offerTitle}
                  </h2>
                  {offers.length === 1 && storeOfferIsClosed(offer) && (
                    <p className="text-sm text-muted-foreground">
                      {ru
                        ? "Закрыто для новых заказов"
                        : "Closed to new orders"}
                    </p>
                  )}
                  {product.kind === "physical" &&
                    billingMode !== "formula" &&
                    priceFormula?.editable &&
                    priceFormula.expression === null && (
                      <p className="text-sm text-muted-foreground">
                        {ru
                          ? "Стоимость товара равна цене за единицу, умноженной на количество."
                          : "The product total is the unit price multiplied by the quantity."}
                      </p>
                    )}
                  {offers.length > 1 && (
                    <label className={settingsFormStyles.label}>
                      {ru ? "Предложение" : "Offer"}
                      <Select
                        className={settingsFormStyles.field}
                        ui="shadcn"
                        aria-label={ru ? "Предложение" : "Offer"}
                        value={offer.id}
                        disabled={update.isPending || refreshing || conflict}
                        onValueChange={selectOffer}
                        options={offerOptions.map((option) => ({
                          ...option,
                          label: offerDrafts[option.value]
                            ? `${option.label} · ${ru ? "Есть изменения" : "Unsaved changes"}`
                            : option.label,
                        }))}
                      />
                    </label>
                  )}
                  <PriceFields
                    language={language}
                    prices={(offerDraft?.base ?? offer).prices}
                    values={offerDraft?.values}
                    newValues={
                      offerDraft?.newValues ??
                      (offer.editable &&
                      !offer.prices.length &&
                      catalogCurrencies?.length
                        ? emptyPriceRow
                        : undefined)
                    }
                    removed={offerDraft?.removed}
                    lockedCurrencyId={lockedCurrencyId}
                    plannedCurrencies={offerDraft?.plannedCurrencies}
                    optionalFirstPrice={offer.editable && !offer.prices.length}
                    currencies={catalogCurrencies}
                    onChange={offer.editable ? changeAmount : undefined}
                    onCurrencyChange={
                      offer.editable ? changeCurrency : undefined
                    }
                    onNewPricesChange={
                      offer.editable ? changeNewPrices : undefined
                    }
                    onRemove={offer.editable ? removePrice : undefined}
                    onRestore={offer.editable ? restorePrice : undefined}
                  />
                  {duplicateCurrency && (
                    <p role="alert" className="text-sm text-destructive">
                      {ru
                        ? "Цена в этой валюте уже появилась. Выберите другую валюту."
                        : "A price in this currency already exists. Choose another currency."}
                    </p>
                  )}
                  {formulaPriceMissing && (
                    <p role="alert" className="text-sm text-destructive">
                      {ru
                        ? "Для тарифа по формуле нужна цена 0 в валюте оплаты работы."
                        : "Formula-based pricing requires a checkout price of 0 in the work currency."}
                    </p>
                  )}
                  {billingMode === "formula" && priceFormula && (
                    <Button
                      type="button"
                      variant="link"
                      className="h-auto w-fit max-w-full whitespace-normal p-0 text-start text-foreground underline underline-offset-4"
                      onClick={() => selectTab("tariff")}
                    >
                      {ru ? "Формула расчёта цены" : "View pricing formula"}
                    </Button>
                  )}
                </section>
              )}
            </fieldset>
            {update.isError && (
              <div className="grid gap-2">
                <p role="alert" className="text-sm text-destructive">
                  {conflict
                    ? ru
                      ? "Данные изменились. Загрузите их заново."
                      : "The data changed. Reload current data."
                    : ru
                      ? "Не удалось сохранить изменения."
                      : "Could not save the changes."}
                </p>
                {conflict && (
                  <Button
                    type="button"
                    variant="outline"
                    className={`${settingsFormStyles.secondary} w-fit`}
                    disabled={refreshing}
                    onClick={() => void refresh()}
                  >
                    {ru ? "Загрузить актуальные данные" : "Reload current data"}
                  </Button>
                )}
              </div>
            )}
            {refreshError && (
              <p role="alert" className="text-sm text-destructive">
                {ru
                  ? "Не удалось загрузить актуальные данные."
                  : "Could not reload current data."}
              </p>
            )}
            {priceRefresh === "review" && (
              <p role="status" className="text-sm text-muted-foreground">
                {ru
                  ? "Цены предложения изменились. Проверьте свой черновик перед сохранением."
                  : "The offer prices changed. Review your draft before saving."}
              </p>
            )}
            {priceRefresh === "unavailable" && (
              <p role="alert" className="text-sm text-destructive">
                {ru
                  ? "Предложение больше недоступно для редактирования. Изменения цен не сохранены."
                  : "This offer is no longer editable. Your price changes were not saved."}
              </p>
            )}
            <div className={settingsFormStyles.actions}>
              <Button
                className={`${settingsFormStyles.primary} w-fit`}
                type="submit"
                disabled={
                  !dirty ||
                  update.isPending ||
                  refreshing ||
                  conflict ||
                  invalidOffer
                }
              >
                {update.isPending
                  ? ru
                    ? "Сохраняем…"
                    : "Saving…"
                  : ru
                    ? "Сохранить изменения"
                    : "Save changes"}
              </Button>
              {saved && (
                <p role="status" className="text-sm">
                  {ru ? "Изменения сохранены." : "Changes saved."}
                </p>
              )}
            </div>
          </form>
        </TabsContent>
        {hasTariff && (
          <TabsContent
            value="tariff"
            forceMount
            hidden={tab !== "tariff"}
            className="mt-4"
          >
            {tariffVisited && (
              <ProductTariff
                canManageBank={canManageBank}
                key={offer?.id}
                offerId={offer?.id}
                offerPrices={offer?.prices}
                metered={billingMode === "formula"}
                subjectId={subjectId}
                storeId={storeId}
                productId={product.id}
                editableOfferId={editablePaymentOfferId}
                priceFormula={priceFormula}
                language={language}
                onRefresh={reload}
                onFormulaDirtyChange={setFormulaDirty}
                onPaymentDirtyChange={setPaymentDirty}
              />
            )}
          </TabsContent>
        )}
        {data.relations && (
          <TabsContent
            value="relations"
            forceMount
            hidden={tab !== "relations"}
            className="mt-4"
          >
            <ProductRelations
              offers={offers}
              selectedOfferId={offer?.id}
              offerOptions={offerOptions}
              onOfferChange={selectOffer}
              offerLocked={update.isPending || refreshing || conflict}
              subjectId={subjectId}
              storeId={storeId}
              productId={product.id}
              language={language}
              editable={data.canEditProduct}
              relations={data.relations}
              onRefresh={async () => Boolean(await reload())}
              onPendingChange={setRelationsBusy}
            />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

function ProductEdit({
  canManageBank,
  subjectId,
  storeId,
  storeSlug,
  productId,
  language,
}: {
  subjectId: string;
  storeId: string;
  storeSlug: string;
  productId: string;
  language: string;
  canManageBank?: boolean;
}) {
  const reading = subjectApi.ecommerceModuleStoreFindByIdProductFindById({
    id: subjectId,
    ecommerceModuleStoreId: storeId,
    ecommerceModuleProductId: productId,
  });
  if (!reading.data && reading.isPending)
    return <StoreFormSkeleton language={language} />;
  if (!reading.data || hasStatus(reading.error, 401, 403, 404)) {
    return (
      <ProductStatus
        language={language}
        error={reading.error}
        retry={() => void reading.refetch()}
      />
    );
  }
  if (
    !reading.data.canEditProduct &&
    !reading.data.offers.some(({ editable }) => editable)
  ) {
    return (
      <p role="alert">
        {language === "ru"
          ? "У вас нет права редактировать этот товар."
          : "You do not have permission to edit this product."}
      </p>
    );
  }
  return (
    <ProductEditForm
      canManageBank={canManageBank}
      data={reading.data}
      language={language}
      subjectId={subjectId}
      storeId={storeId}
      storeSlug={storeSlug}
      reload={async () => {
        const refreshed = await reading.refetch();
        return refreshed.isSuccess ? refreshed.data : undefined;
      }}
    />
  );
}

export function ClientComponent({
  widgetId,
  ecommerceModuleStore,
  ecommerceModuleProductId,
  language,
}: IProductPageProps) {
  return (
    <StoreSection
      skeleton={<StoreFormSkeleton language={language} />}
      widgetId={widgetId}
      ecommerceModuleStore={ecommerceModuleStore}
      language={language}
      section="products"
    >
      {(session) =>
        session.access && storeMembership(session.access.store).owner ? (
          <ProductEdit
            canManageBank={storeMembership(session.access.store).owner}
            key={`${session.access.subjectId}:${ecommerceModuleStore.id}:${ecommerceModuleProductId}:${language}`}
            subjectId={session.access.subjectId}
            storeId={ecommerceModuleStore.id}
            storeSlug={ecommerceModuleStore.slug}
            productId={ecommerceModuleProductId}
            language={language}
          />
        ) : (
          <StoreSectionStatus
            session={session}
            language={language}
            deniedMessage={
              language === "ru"
                ? "У вас нет права редактировать товары этого магазина."
                : "You do not have permission to edit this store's products."
            }
          />
        )
      }
    </StoreSection>
  );
}
