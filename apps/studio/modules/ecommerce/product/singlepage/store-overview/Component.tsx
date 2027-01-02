import { variant, type IComponentProps } from "./interface";
import { Facts } from "../../../../shared/Facts";
import { Edit } from "../../../store/shared/Details";
import { Component as ProductGallery } from "../../../../ecommerce/product/singlepage/gallery";
import { ImageIcon } from "lucide-react";
import { s, stack, Panel } from "../../../../shared/store-fields";
import {
  describe,
  kinds,
  offerPrice,
} from "../../../../ecommerce/store/shared/catalog";
import { isBank } from "../../../../ecommerce/store/shared/estimate";

function Gallery({
  images,
  title,
  productId,
}: {
  images: string[];
  title: string;
  productId?: string;
}) {
  if (!images.length)
    return (
      <div className="grid min-h-40 place-items-center rounded-xl bg-muted">
        <ImageIcon className="text-muted-foreground" aria-hidden size={36} />
      </div>
    );
  return (
    <ProductGallery
      variant="gallery"
      embedded
      productId={productId}
      title={title}
      images={images.map((src, i) => ({ src, alt: title + " · " + (i + 1) }))}
    />
  );
}
export function Component({
  item,
  data,
  companies,
  en,
  navigate,
}: IComponentProps) {
  const type = kinds(en).find(
    ([id]) => id === (item.service || item.kind),
  )?.[1];
  const b = item.bankPrice;
  const attrs = data.attributes.filter((a) => item.attributeIds.includes(a.id));
  const yes = (v: boolean) => (v ? (en ? "Yes" : "Да") : en ? "No" : "Нет");
  return (
    <div
      className={stack}
      data-module="ecommerce"
      data-model="product"
      data-variant={variant}
      data-ds-block="ecommerce.product.store-overview"
      data-id={item.id}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={s.title + " [overflow-wrap:anywhere]"}>{item.title}</h2>
        <Edit
          label={en ? "Edit offer" : "Изменить предложение"}
          onClick={() => navigate("productEdit", item.id)}
        />
      </div>
      <section
        className={
          s.panel +
          " grid min-w-0 items-start gap-6 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-10"
        }
      >
        <Gallery productId={item.id} images={item.photos} title={item.title} />
        <div className={stack + " [overflow-wrap:anywhere]"}>
          <div className="flex flex-wrap gap-2">
            {[
              type,
              ...data.categories
                .filter((c) => item.categoryIds.includes(c.id))
                .map((c) => c.title),
            ].map((t, i) => (
              <span
                key={i}
                className="rounded-lg bg-muted px-3 py-1 text-sm font-medium"
              >
                {t}
              </span>
            ))}
          </div>
          <p className="text-2xl font-semibold tracking-tight tabular-nums">
            {offerPrice(item, en)}
          </p>
          {item.shortDescription && (
            <p className="font-medium">{item.shortDescription}</p>
          )}
          <p className="whitespace-pre-line leading-7 text-muted-foreground">
            {item.description}
          </p>
          <Facts
            rows={[
              [en ? "SKU" : "Артикул", item.sku],
              [
                en ? "Billing" : "Оплата",
                item.type === "subscription"
                  ? (en ? "Subscription" : "Подписка") + " · " + item.interval
                  : item.workPaymentMode === "fixed-result"
                    ? en
                      ? "Upon approval"
                      : "После согласования"
                    : item.workPaymentMode === "metered"
                      ? en
                        ? "Metered"
                        : "По факту использования"
                      : en
                        ? "One-time"
                        : "Разовая",
              ],
              [
                en ? "Stock" : "Остаток",
                item.stock || (en ? "Unlimited" : "Без ограничений"),
              ],
              [
                en ? "Price formula" : "Формула цены",
                !isBank(item) ? item.formula : "",
              ],
            ]}
          />
        </div>
      </section>
      <div className="grid min-w-0 items-start gap-5 md:grid-cols-2">
        <Panel title={en ? "Catalog" : "Каталог"}>
          <Facts
            rows={[
              [
                en ? "Categories" : "Категории",
                data.categories
                  .filter((c) => item.categoryIds.includes(c.id))
                  .map((c) => c.title)
                  .join(", ") || "—",
              ],
              ...attrs.map((a): [string, string] => {
                const key = data.attributeKeys.find((k) => k.id === a.keyId);
                return [key?.title ?? a.adminTitle, describe(a, key, en)];
              }),
              [
                en ? "Related offers" : "Связанные предложения",
                data.products
                  .filter((x) => item.relatedIds.includes(x.id))
                  .map((x) => x.title)
                  .join(", "),
              ],
              [
                en ? "CRM funnels" : "Воронки CRM",
                data.crm.workflows
                  .filter((w) => item.funnelIds.includes(w.id))
                  .map((w) => w.title)
                  .join(", "),
              ],
            ]}
          />
        </Panel>
        <Panel title={en ? "Offer details" : "Параметры предложения"}>
          <Facts
            rows={[
              [en ? "Internal name" : "Внутреннее название", item.adminTitle],
              [en ? "URL slug" : "Адрес", item.slug],
              [
                en ? "Product variant key" : "Ключ варианта товара",
                item.configurationKey,
              ],
              [
                en ? "Visible" : "Виден",
                yes(
                  item.variant !== "hidden" && item.offerVariant !== "hidden",
                ),
              ],
              [en ? "Offer variant" : "Вариант предложения", item.offerVariant],
              [en ? "Display order" : "Порядок показа", item.orderIndex || "0"],
              [en ? "CSS class" : "CSS-класс", item.className],
              [
                en ? "Accept new orders" : "Приём заказов",
                yes(!item.closedForNewOrders),
              ],
              [
                en ? "One unit per order" : "Одна единица в заказе",
                yes(item.singleUnitPerOrder),
              ],
              [
                en ? "Available separately" : "Можно заказать отдельно",
                yes(item.standalone),
              ],
              [
                en ? "Page widgets" : "Виджеты страницы",
                item.widgets.map((x) => x.title || x.type).join(", "),
              ],
            ]}
          />
        </Panel>
        {isBank(item) && (
          <Panel title={en ? "Bank terms" : "Условия банка"}>
            <Facts
              rows={[
                [en ? "Currency" : "Валюта", b.base],
                [
                  en ? "Quote currency" : "Валюта котировки",
                  item.service === "exchange" ? b.quote : "",
                ],
                [en ? "Buy rate" : "Курс покупки", b.bid],
                [en ? "Sell rate" : "Курс продажи", b.ask],
                [
                  en ? "Quote duration, sec" : "Фиксация курса, сек.",
                  b.quoteSeconds,
                ],
                [en ? "Valid until" : "Действует до", b.validUntil],
                [
                  en ? "Fees" : "Комиссии",
                  b.fees
                    .map((f) =>
                      [
                        f.kind === "percentage"
                          ? f.value + "%"
                          : f.value +
                            " " +
                            (item.service === "exchange" && f.basis === "target"
                              ? b.quote
                              : b.base),
                        f.payer === "sender"
                          ? en
                            ? "Sender"
                            : "Отправитель"
                          : en
                            ? "Recipient"
                            : "Получатель",
                        f.side &&
                          (f.side === "bid"
                            ? en
                              ? "Buy"
                              : "Покупка"
                            : en
                              ? "Sell"
                              : "Продажа"),
                        f.basis === "target"
                          ? en
                            ? "Received amount"
                            : "Сумма получения"
                          : en
                            ? "Sent amount"
                            : "Сумма отправки",
                        f.refundable
                          ? en
                            ? "Refundable"
                            : "Возвратная"
                          : en
                            ? "Non-refundable"
                            : "Невозвратная",
                        companies.find((x) => x.id === f.recipientStoreId)
                          ?.title || data.company.title,
                        data.products.find((x) => x.id === f.offerId)?.title,
                      ]
                        .filter(Boolean)
                        .join(" · "),
                    )
                    .join("\n") || "—",
                ],
              ]}
            />
          </Panel>
        )}
        {(item.kind === "physical" || item.service === "delivery") && (
          <Panel title={en ? "Delivery" : "Доставка"}>
            <Facts
              rows={[
                [en ? "Required" : "Обязательна", yes(item.requiredDelivery)],
                [en ? "Method" : "Способ", item.receiptMethod],
                [en ? "Regions" : "Регионы", item.regionIds.join(", ")],
                [en ? "Route" : "Маршрут", item.routeProfile],
                [
                  en ? "Quote duration, min" : "Срок расчёта, мин.",
                  item.quoteMinutes,
                ],
                [
                  en ? "Origin" : "Отправление",
                  [item.latitude, item.longitude].filter(Boolean).join(", "),
                ],
                [
                  en ? "Packages" : "Упаковка",
                  item.packages
                    .map(
                      (x) =>
                        x.count +
                        " × " +
                        [x.length_cm, x.width_cm, x.height_cm].join(" × ") +
                        " cm · " +
                        x.weight_kg +
                        " kg",
                    )
                    .join("\n"),
                ],
              ]}
            />
          </Panel>
        )}
      </div>
    </div>
  );
}
