"use client";

import { variant, type IComponentProps } from "./interface";
import { Component as Attribute } from "../../../attribute";
import { Component as Category } from "../../../category";
import { Component as AttributeKey } from "../../../attribute-key";
import { useState } from "react";
import { OfferSeo } from "./OfferSeo";
import {
  Choice,
  Panel,
  pair,
  stack,
  split,
  Text,
  Toggle,
  uid,
  Photos,
  Actions,
  Relations,
  s,
} from "../../../../shared/store-fields";
import { entityMetadataSchema } from "@sps/shared-utils/metadata";
import { blankOffer, kinds, type Offer } from "../../../store/shared/catalog";
import { isBank, pricingError, examples } from "../../../store/shared/estimate";
import { Pricing, Delivery } from "./Pricing";
import {
  Identity,
  checkRecord,
  normalize,
  type CatalogFormProps,
  labels,
  type Directory,
} from "../../../store/shared/Records";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";

export function Component({
  data,
  companies,
  en,
  original,
  navigate,
  update,
}: IComponentProps) {
  const [item, set] = useState<Offer>(() => original ?? blankOffer(uid()));
  const [catalog, setCatalog] = useState({
    categories: data.categories,
    attributeKeys: data.attributeKeys,
    attributes: data.attributes,
  });
  const [add, setAdd] = useState<Directory>();
  const [error, setError] = useState("");
  const [calculate, setCalculate] = useState(!!item.formula);
  const [valid, validate] = useState(true);
  const patch = (change: Partial<Offer>) => {
    setError("");
    set((prev) => ({ ...prev, ...change }));
  };
  const type = item.service || item.kind;
  const custom: Record<string, string> = {};
  const customLabels: Record<string, string> = {};
  catalog.attributes.forEach((a) => {
    const key = catalog.attributeKeys.find((k) => k.id === a.keyId);
    if (key?.field === "number" && item.attributeIds.includes(a.id)) {
      const slug = key.slug.toLowerCase().replace(/-/g, "_");
      const name =
        /^[a-z][a-z0-9_]*$/.test(slug) &&
        !(slug in examples) &&
        slug !== "unit_price" &&
        !(slug in custom)
          ? slug
          : "attr_" + a.id.replace(/[^a-z0-9_]/g, "_");
      custom[name] = a.value;
      customLabels[name] = key.title;
    }
  });
  const props = { en, item, patch };
  const cancel = () =>
    navigate(original ? "productDetail" : "products", original?.id);
  const save = en ? "Save offer" : "Сохранить предложение";
  function pick(value: string) {
    const service = ["exchange", "transfer", "delivery"].includes(value)
      ? value
      : "";
    const kind = service ? "service" : value;
    setCalculate(value === "delivery");
    patch({
      service,
      kind,
      ...(value === "transfer" && {
        bankPrice: {
          ...item.bankPrice,
          bid: "",
          ask: "",
          fees: item.bankPrice.fees.map((f) => ({ ...f, side: "" as const })),
        },
      }),
      type: kind === "deposit" || service ? "one_off" : item.type,
      singleUnitPerOrder: kind === "service" || kind === "deposit",
      workPaymentMode: value === "service" ? "fixed-result" : "",
      requiredDelivery: value === "delivery",
      receiptMethod: value === "delivery" ? "shipping" : "",
      formula: value === "delivery" ? "unit_price * distance_km" : "",
    });
  }
  if (add) {
    const options: CatalogFormProps = {
      en,
      data: catalog,
      onCancel: () => setAdd(undefined),
      onSave: (change, id) => {
        setCatalog({ ...catalog, ...change });
        if (add === "categories")
          patch({ categoryIds: [...item.categoryIds, id] });
        if (add === "attributes")
          patch({ attributeIds: [...item.attributeIds, id] });
        setAdd(undefined);
      },
    };
    return (
      <div
        data-module="ecommerce"
        data-model="product"
        data-variant={variant}
        data-ds-block="ecommerce.product.store-form"
        data-id={original?.id}
        className={stack + " mx-auto w-full max-w-3xl"}
      >
        <h2 className={s.title}>{labels(en)[add]}</h2>
        {add === "attributes" ? (
          <Attribute {...options} variant="store-form" />
        ) : add === "categories" ? (
          <Category {...options} variant="store-form" />
        ) : (
          <AttributeKey {...options} variant="store-form" />
        )}
      </div>
    );
  }
  return (
    <form
      data-module="ecommerce"
      data-model="product"
      data-variant={variant}
      data-ds-block="ecommerce.product.store-form"
      data-id={original?.id}
      className={stack}
      onSubmit={(event) => {
        event.preventDefault();
        const record = normalize(item);
        record.configurationKey = record.configurationKey.trim();
        record.sku = record.sku.trim() || record.slug.toUpperCase();
        record.regionIds = record.regionIds
          .map((x) => x.trim())
          .filter(Boolean);
        const message =
          checkRecord(record, data.products, en) ||
          (calculate &&
            !record.formula.trim() &&
            (en ? "Enter a formula." : "Введите формулу.")) ||
          pricingError(record, en, custom) ||
          ((!valid ||
            !entityMetadataSchema.safeParse(record.metadata).success) &&
            (en
              ? "Check the SEO fields and metadata."
              : "Проверьте поля SEO и метаданные.")) ||
          (data.products.some(
            (x) => x.id !== record.id && x.sku === record.sku,
          ) &&
            (en ? "This SKU is already in use." : "Этот артикул уже занят."));
        if (message) return setError(message);
        update({
          ...catalog,
          products: [
            record,
            ...data.products.filter((x) => x.id !== record.id),
          ].sort((a, b) => +a.orderIndex - +b.orderIndex),
        });
        navigate("productDetail", record.id);
      }}
    >
      <h2 className={s.title}>
        {original
          ? en
            ? "Edit offer"
            : "Редактирование предложения"
          : en
            ? "New offer"
            : "Новое предложение"}
      </h2>
      <div className={split}>
        <div className={stack}>
          <Identity
            item={item}
            patch={patch}
            extra={["shortDescription", "description"]}
            en={en}
          />
          <Panel title={en ? "Photos" : "Фотографии"}>
            <Photos
              en={en}
              value={item.photos}
              onChange={(photos) => patch({ photos })}
            />
          </Panel>
          <Panel title={en ? "Catalog" : "Каталог"}>
            <Category
              variant="store-select"
              en={en}
              items={catalog.categories}
              value={item.categoryIds}
              onChange={(categoryIds) => patch({ categoryIds })}
              onCreate={() => setAdd("categories")}
            />
            <Attribute
              variant="store-select"
              en={en}
              items={catalog.attributes}
              keys={catalog.attributeKeys}
              value={item.attributeIds}
              onChange={(attributeIds) => patch({ attributeIds })}
              onCreate={() => setAdd("attributes")}
            />
            <Relations
              en={en}
              label={en ? "Related offers" : "Связанные предложения"}
              options={data.products
                .filter((x) => x.id !== item.id)
                .map((x) => [x.id, x.title])}
              value={item.relatedIds}
              onChange={(relatedIds) => patch({ relatedIds })}
            />
          </Panel>
        </div>
        <div className={stack}>
          <Panel title={en ? "Offer details" : "Параметры предложения"}>
            <Choice
              label={en ? "Offer type" : "Тип предложения"}
              value={type}
              onChange={(v) => {
                if (v !== type) pick(v);
              }}
              options={kinds(en)}
            />
            {!item.service && item.kind !== "deposit" && (
              <Choice
                label={en ? "Billing" : "Оплата"}
                value={item.type}
                options={[
                  ["one_off", en ? "One-time" : "Разовая"],
                  ["subscription", en ? "Subscription" : "Подписка"],
                ]}
                onChange={(v) => patch({ type: v as Offer["type"] })}
              />
            )}
            {item.type === "subscription" && (
              <Choice
                label={en ? "Billing interval" : "Период подписки"}
                value={item.interval}
                options={[
                  ["day", en ? "Daily" : "День"],
                  ["week", en ? "Weekly" : "Неделя"],
                  ["month", en ? "Monthly" : "Месяц"],
                  ["year", en ? "Yearly" : "Год"],
                ]}
                onChange={(interval) => patch({ interval })}
              />
            )}
            {type === "service" && (
              <Choice
                label={en ? "Payment timing" : "Оплата услуги"}
                options={[
                  ["fixed-result", en ? "Upon approval" : "После согласования"],
                  ["metered", en ? "Metered" : "По факту использования"],
                  ["", en ? "In cart" : "В корзине"],
                ]}
                value={item.workPaymentMode}
                onChange={(workPaymentMode) => patch({ workPaymentMode })}
              />
            )}
            <div className={pair}>
              <Text
                label={en ? "SKU" : "Артикул"}
                value={item.sku}
                placeholder={en ? "Automatic" : "Автоматически"}
                onChange={(sku) => patch({ sku })}
              />
              <Text
                label={en ? "Product variant key" : "Ключ варианта товара"}
                value={item.configurationKey}
                placeholder={
                  en ? "Optional, e.g. A4" : "Необязательно, например A4"
                }
                maxLength={200}
                aria-describedby="offer-variant-hint"
                onChange={(configurationKey) => patch({ configurationKey })}
              />
            </div>
            <p
              id="offer-variant-hint"
              className="text-sm leading-5 text-muted-foreground"
            >
              {en
                ? "The cart compares offers for the same product with matching keys. Use different keys for A4 and A3 prints. Leave blank for a single variant."
                : "Корзина сравнивает предложения одного товара с одинаковым ключом. Для печати A4 и A3 укажите разные ключи. Если вариант один, оставьте поле пустым."}
            </p>
          </Panel>
          <Pricing
            {...props}
            recipients={companies.map((c) => [c.id, c.title])}
            currentStore={data.company.id}
            feeOffers={data.products
              .filter((x) => x.id !== item.id)
              .map((x) => [x.id, x.title])}
            custom={custom}
            customLabels={customLabels}
            calculate={calculate}
            setCalculate={setCalculate}
          />
          <Panel title={en ? "Availability" : "Доступность"}>
            {!isBank(item) && (
              <>
                <Text
                  label={en ? "Stock" : "Остаток"}
                  placeholder={en ? "Unlimited" : "Без ограничений"}
                  type="number"
                  min="0"
                  value={item.stock}
                  onChange={(stock) => patch({ stock })}
                />
                <Toggle
                  label={en ? "One unit per order" : "Одна единица в заказе"}
                  checked={item.singleUnitPerOrder}
                  onChange={(singleUnitPerOrder) =>
                    patch({ singleUnitPerOrder })
                  }
                />
                <Toggle
                  label={
                    en ? "Can be ordered separately" : "Можно заказать отдельно"
                  }
                  checked={item.standalone}
                  onChange={(standalone) => patch({ standalone })}
                />
              </>
            )}
            <Toggle
              label={en ? "Close to new orders" : "Закрыть для новых заказов"}
              checked={item.closedForNewOrders}
              onChange={(closedForNewOrders) => patch({ closedForNewOrders })}
            />
            <Relations
              en={en}
              label={en ? "CRM funnels" : "Воронки CRM"}
              options={data.crm.workflows.map((w) => [w.id, w.title])}
              value={item.funnelIds}
              onChange={(funnelIds) => patch({ funnelIds })}
            />
          </Panel>
          {(type === "physical" || type === "delivery") && (
            <Delivery {...props} />
          )}
        </div>
      </div>
      <div className={split}>
        <div className={stack}>
          <WebsiteBuilderModuleWidget
            variant="store-editor"
            value={item.widgets}
            en={en}
            onChange={(widgets) => patch({ widgets })}
          />
          <Panel title={en ? "Storefront placement" : "Размещение на витрине"}>
            <Choice
              label={en ? "Offer variant" : "Вариант предложения"}
              value={item.offerVariant}
              options={[
                ["default", en ? "Standard" : "Обычное"],
                ["provider", en ? "Provider" : "Поставщик"],
                ["hidden", en ? "Hidden" : "Скрытое"],
              ]}
              onChange={(offerVariant) => patch({ offerVariant })}
            />
            <div className={pair}>
              <Text
                label={en ? "Display order" : "Порядок показа"}
                type="number"
                step="1"
                value={item.orderIndex}
                onChange={(orderIndex) => patch({ orderIndex })}
              />
              <Text
                label={en ? "CSS class" : "CSS-класс"}
                value={item.className}
                onChange={(className) => patch({ className })}
              />
            </div>
          </Panel>
        </div>
        <div className={stack}>
          <OfferSeo {...props} validate={validate} />
        </div>
      </div>
      <Actions en={en} error={error} label={save} onCancel={cancel} />
    </form>
  );
}
