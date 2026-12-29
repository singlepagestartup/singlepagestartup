"use client";

import { Button, settingsFormStyles } from "@sps/shared-ui-shadcn";
import { Select } from "@sps/ui-adapter";
import type { IModel as IEcommerceModuleStore } from "@sps/ecommerce/models/store/sdk/model";
import { Component as Subject } from "@sps/rbac/models/subject/frontend/component";

import type {
  IModel as ISubject,
  IStoreProductCreate,
  ICatalogCreateOfferResult,
  IStoreCurrency,
  IStoreCatalogDirectoryItem,
} from "@sps/rbac/models/subject/sdk/model";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { storeProductHref } from "../../paths";
import {
  newPriceChanges,
  PriceFields,
  type INewPriceDraft,
} from "../edit/PriceFields";
import {
  ProductTranslations,
  type TProductTranslations,
} from "../edit/ProductTranslations";
import { ProductDirectoryField } from "./ProductDirectoryField";
import { ProductPhotos } from "../ProductPhotos";

interface IProductFormProps {
  subjectId: string;
  ecommerceModuleStore: IEcommerceModuleStore;
  language: string;
}

const blankProduct = { title: null, shortDescription: null, description: null };

export function ProductForm({
  subject,
  ecommerceModuleStore,
  language,
}: Omit<IProductFormProps, "subjectId"> & { subject: ISubject }) {
  return (
    <Subject
      variant="me-ecommerce-module-store-product-create"
      isServer={false}
      dataSource="props"
      data={subject}
      language={language}
      ecommerceModuleStoreId={ecommerceModuleStore.id}
    >
      {(form) => (
        <ProductFormView
          subjectId={subject.id}
          ecommerceModuleStore={ecommerceModuleStore}
          language={language}
          {...form}
        />
      )}
    </Subject>
  );
}
interface IProductFormViewProps extends IProductFormProps {
  currencies: IStoreCurrency[];
  pending: boolean;
  failed: boolean;
  retry: () => void;
  saving: boolean;
  create: (input: {
    data: IStoreProductCreate;
    images: File[];
  }) => Promise<ICatalogCreateOfferResult>;
}

function ProductFormView({
  subjectId,
  ecommerceModuleStore,
  language,
  currencies,
  pending,
  failed,
  retry,
  saving,
  create,
}: IProductFormViewProps) {
  const ru = language === "ru";
  const router = useRouter();
  const storeId = ecommerceModuleStore.id;

  const [texts, setTexts] = useState<TProductTranslations>({});
  const [titleError, setTitleError] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<"service" | "physical">("service");
  const [priceDrafts, setPriceDrafts] = useState<INewPriceDraft[]>();
  const [categories, setCategories] = useState<IStoreCatalogDirectoryItem[]>(
    [],
  );
  const [attributes, setAttributes] = useState<IStoreCatalogDirectoryItem[]>(
    [],
  );
  const [images, setImages] = useState<File[]>([]);
  const [failure, setFailure] = useState("");
  const submitting = useRef(false);
  const [created, setCreated] = useState(false);

  const firstCurrency = currencies[0];
  const drafts =
    priceDrafts ??
    (firstCurrency
      ? [{ key: 0, currencyId: firstCurrency.id, amount: "" }]
      : []);
  const prices = newPriceChanges(drafts, []);
  const canSubmitPrices =
    !failed &&
    prices.length > 0 &&
    drafts.every(({ currencyId }) =>
      currencies.some(({ id }) => id === currencyId),
    );

  function localized(field: "title" | "shortDescription" | "description") {
    const result: Record<string, string> = {};
    for (const [locale, translation] of Object.entries(texts)) {
      const value = translation[field]?.trim();
      if (value) result[locale] = value;
    }
    return result;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !subjectId || !canSubmitPrices) return;
    const title = localized("title");
    const adminTitle = title[language] || Object.values(title)[0];
    if (!adminTitle) {
      setTitleError(true);
      titleInput.current?.focus();
      return;
    }
    submitting.current = true;
    setFailure("");
    try {
      const { product } = await create({
        images,
        data: {
          language,
          product: {
            title,
            adminTitle,
            shortDescription: localized("shortDescription"),
            description: localized("description"),
            kind,
            type: "one_off",
            singleUnitPerOrder: kind === "service",
            ...(kind === "service" && { formula: "unit_price * quantity" }),
          },
          prices,
          categoryIds: categories.map(({ id }) => id),
          attributeIds: attributes.map(({ id }) => id),
          settings: {
            standalone: true,
            ...(kind === "service" && { workPaymentMode: "fixed-result" }),
          },
        },
      });
      setCreated(true);
      router.push(
        storeProductHref(language, ecommerceModuleStore.slug, product.id),
      );
    } catch (error) {
      submitting.current = false;
      setFailure(
        error instanceof Error
          ? error.message
          : ru
            ? "Не удалось добавить товар."
            : "Could not add the product.",
      );
    }
  }

  return (
    <form onSubmit={submit}>
      <fieldset className="grid min-w-0 gap-4" disabled={saving || created}>
        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <ProductTranslations
            disabled={saving || created}
            product={blankProduct}
            language={language}
            drafts={texts}
            titleError={titleError}
            titleInputRef={titleInput}
            onChange={(locale, field, value) => {
              if (field === "title") setTitleError(false);
              setTexts((before) => ({
                ...before,
                [locale]: { ...before[locale], [field]: value },
              }));
            }}
          />
          <div className="grid min-w-0 gap-4">
            <section className={`${settingsFormStyles.panel} grid gap-5`}>
              <label className={settingsFormStyles.label}>
                {ru ? "Тип товара" : "Product type"}
                <Select
                  ui="shadcn"
                  aria-label={ru ? "Тип товара" : "Product type"}
                  className={settingsFormStyles.field}
                  value={kind}
                  onValueChange={(value) =>
                    setKind(value === "physical" ? "physical" : "service")
                  }
                  options={[
                    {
                      value: "service",
                      label: ru
                        ? "Услуга с оплатой после приёмки"
                        : "Service paid after acceptance",
                    },
                    {
                      value: "physical",
                      label: ru ? "Физический товар" : "Physical product",
                    },
                  ]}
                />
              </label>
              <h2 className={settingsFormStyles.title}>
                {kind === "physical"
                  ? ru
                    ? "Цены за единицу"
                    : "Unit prices"
                  : ru
                    ? "Цены"
                    : "Prices"}
              </h2>
              {failed ? (
                <div className="grid justify-items-start gap-2">
                  <p role="alert" className="text-sm text-destructive">
                    {ru
                      ? "Не удалось загрузить валюты."
                      : "Could not load currencies."}
                  </p>
                  <Button type="button" variant="outline" onClick={retry}>
                    {ru ? "Повторить" : "Retry"}
                  </Button>
                </div>
              ) : pending ? (
                <p role="status" className="text-sm text-muted-foreground">
                  {ru ? "Загрузка валют…" : "Loading currencies…"}
                </p>
              ) : currencies.length ? (
                <PriceFields
                  language={language}
                  prices={[]}
                  newValues={drafts}
                  currencies={currencies.map(({ id, title }) => ({
                    id,
                    title,
                    symbol: "",
                  }))}
                  maxNewPrices={20}
                  onNewPricesChange={setPriceDrafts}
                />
              ) : (
                <p role="status" className="text-sm text-muted-foreground">
                  {ru ? "Нет доступных валют." : "No currencies available."}
                </p>
              )}
            </section>
            <section className={`${settingsFormStyles.panel} grid gap-5`}>
              <h2 className={settingsFormStyles.title}>
                {ru ? "Каталог" : "Catalogue"}
              </h2>
              <ProductDirectoryField
                kind="categories"
                subjectId={subjectId}
                storeId={storeId}
                language={language}
                selected={categories}
                onChange={setCategories}
              />
              <ProductDirectoryField
                kind="attributes"
                subjectId={subjectId}
                storeId={storeId}
                language={language}
                selected={attributes}
                onChange={setAttributes}
              />
            </section>
          </div>
        </div>
        <section className={`${settingsFormStyles.panel} grid gap-4`}>
          <h2 className={settingsFormStyles.title}>
            {ru ? "Фотографии" : "Photos"}
          </h2>
          <ProductPhotos
            language={language}
            files={images}
            onChange={setImages}
            disabled={saving || created}
          />
        </section>
        {failure && (
          <p role="alert" className="text-sm text-destructive">
            {failure}
          </p>
        )}
        <Button
          type="submit"
          className={`${settingsFormStyles.primary} justify-self-end`}
          disabled={saving || created || !canSubmitPrices}
        >
          {saving
            ? ru
              ? "Сохранение…"
              : "Saving…"
            : ru
              ? "Сохранить товар"
              : "Save product"}
        </Button>
      </fieldset>
    </form>
  );
}
