"use client";

import { Button } from "@sps/shared-ui-shadcn/button";
import { settingsFormStyles } from "@sps/shared-ui-shadcn/form/styles";
import { Input } from "@sps/shared-ui-shadcn/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@sps/shared-ui-shadcn/select/primitives";
import { Textarea } from "@sps/shared-ui-shadcn/textarea";
import { Ticket } from "lucide-react";
import { useId, useState } from "react";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import {
  variant,
  type IComponentProps,
  type IPublicationProduct,
} from "./interface";

const defaults: IPublicationProduct[] = [
  {
    id: "design-practice",
    title: "Практика дизайна",
    type: "Подписка · Месяц",
    price: "990 ₽",
  },
  {
    id: "editing-guide",
    title: "Руководство по редактуре",
    type: "Разовая покупка",
    price: "1 490 ₽",
  },
];

interface IProductSelectProps {
  label: string;
  defaultValue?: string;
  options: { value: string; label: string }[];
  onValueChange?: (value: string) => void;
}

function ProductSelect({
  label,
  defaultValue,
  options,
  onValueChange,
}: IProductSelectProps) {
  const id = useId();
  return (
    <div className={settingsFormStyles.label}>
      <label htmlFor={id}>{label}</label>
      <Select defaultValue={defaultValue} onValueChange={onValueChange}>
        <SelectTrigger id={id} className={settingsFormStyles.field}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function Component({
  empty,
  language,
  author,
  items,
  onBack,
  onCreate,
}: IComponentProps) {
  const en = language === "en";
  const [created, setCreated] = useState<IPublicationProduct[]>([]);
  const products = [...(items ?? created), ...defaults];
  const [period, setPeriod] = useState("month");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [error, setError] = useState("");
  function create() {
    const amount = Number(price.replace(",", "."));
    if (!name.trim() || !Number.isFinite(amount) || amount <= 0) {
      setError(
        en
          ? "Enter a product name and a positive price."
          : "Введите название и цену больше нуля.",
      );
      return;
    }
    const interval =
      period === "year"
        ? en
          ? "Year"
          : "Год"
        : period === "week"
          ? en
            ? "Week"
            : "Неделя"
          : en
            ? "Month"
            : "Месяц";
    const product = {
      id: crypto.randomUUID(),
      title: name.trim(),
      description,
      type:
        type === "one_off"
          ? en
            ? "One-off purchase"
            : "Разовая покупка"
          : (en ? "Subscription · " : "Подписка · ") + interval,
      price:
        amount.toLocaleString(en ? "en-US" : "ru-RU", {
          maximumFractionDigits: 2,
        }) + " ₽",
    };
    if (onCreate) onCreate(product);
    else setCreated((current) => [product, ...current]);
    setName("");
    setDescription("");
    setPrice("");
    setError("");
  }

  const panel = settingsFormStyles.panel + " grid gap-4";
  const [type, setType] = useState("one_off");

  return (
    <div data-module="rbac" data-model="widget" data-variant={variant}>
      <WebsiteBuilderModuleWidget
        variant="content-ecommerce-default"
        title={en ? "Publication products" : "Продукты для публикаций"}
      >
        <div className="grid gap-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {en ? "Author profile · " : "Профиль автора · "}
              <strong className="text-foreground">
                {author ?? "Мария Волкова"}
              </strong>
            </p>
            <Button
              type="button"
              variant="outline"
              className={settingsFormStyles.secondary}
              onClick={onBack}
            >
              {en ? "My publications" : "Мои публикации"}
            </Button>
          </div>
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <section className={panel}>
              <h3 className={settingsFormStyles.title}>
                {en ? "Products" : "Продукты профиля"}
              </h3>
              {empty ? (
                <p className="text-sm text-muted-foreground">
                  У этого профиля пока нет продуктов для публикаций.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {products.map((product) => (
                    <li
                      key={product.id}
                      className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 py-4 text-sm"
                    >
                      <span className="grid size-10 place-items-center rounded-xl bg-muted">
                        <Ticket aria-hidden="true" className="size-5" />
                      </span>
                      <span className="grid gap-1 [overflow-wrap:anywhere]">
                        <span className="font-semibold">{product.title}</span>
                        {product.description && (
                          <span className="text-muted-foreground">
                            {product.description}
                          </span>
                        )}
                        <span className="text-muted-foreground">
                          {product.type}
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {product.price}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className={panel}>
              {empty ? (
                <div className="grid gap-3 text-sm">
                  <p>Создайте магазин, чтобы продавать доступ к публикациям.</p>
                  <div className="flex flex-wrap gap-3">
                    <Button
                      type="button"
                      className={settingsFormStyles.primary}
                    >
                      Создать магазин
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className={settingsFormStyles.secondary}
                    >
                      Обновить список магазинов
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <h3 className={settingsFormStyles.title}>
                      {en ? "Create product" : "Создать продукт"}
                    </h3>
                    <p className={settingsFormStyles.description}>
                      {en
                        ? "One product can unlock several articles."
                        : "Один продукт может открывать доступ к нескольким статьям этого профиля."}
                    </p>
                  </div>
                  <ProductSelect
                    label={en ? "Store" : "Магазин"}
                    defaultValue="volkova"
                    options={[{ value: "volkova", label: "Студия Волковой" }]}
                  />
                  <label className={settingsFormStyles.label}>
                    {en ? "Product name" : "Название продукта"}
                    <Input
                      className={settingsFormStyles.field}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
                  </label>
                  <label className={settingsFormStyles.label}>
                    {en ? "Description" : "Описание продукта"}
                    <Textarea
                      className={settingsFormStyles.textarea}
                      rows={3}
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                    />
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className={settingsFormStyles.label}>
                      {en ? "Price" : "Цена"}
                      <Input
                        className={settingsFormStyles.field}
                        inputMode="decimal"
                        value={price}
                        onChange={(event) => setPrice(event.target.value)}
                      />
                    </label>
                    <ProductSelect
                      label={en ? "Currency" : "Валюта"}
                      defaultValue="rub"
                      options={[{ value: "rub", label: "Рубль ₽" }]}
                    />
                    <ProductSelect
                      label={en ? "Purchase type" : "Тип покупки"}
                      defaultValue="one_off"
                      onValueChange={setType}
                      options={[
                        { value: "one_off", label: "Разовая покупка" },
                        { value: "subscription", label: "Подписка" },
                      ]}
                    />
                    {type === "subscription" && (
                      <ProductSelect
                        label={en ? "Subscription interval" : "Период подписки"}
                        defaultValue="month"
                        onValueChange={setPeriod}
                        options={[
                          { value: "week", label: "Неделя" },
                          { value: "month", label: "Месяц" },
                          { value: "year", label: "Год" },
                        ]}
                      />
                    )}
                  </div>
                  {error && (
                    <p role="alert" className="text-sm text-destructive">
                      {error}
                    </p>
                  )}
                  <Button
                    type="button"
                    onClick={create}
                    className={settingsFormStyles.primary + " justify-self-end"}
                  >
                    {en ? "Create product" : "Создать продукт"}
                  </Button>
                </>
              )}
            </section>
          </div>
        </div>
      </WebsiteBuilderModuleWidget>
    </div>
  );
}
