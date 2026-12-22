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
import { ChevronRight, Ticket } from "lucide-react";
import { useId, useState } from "react";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { variant, type IComponentProps } from "./interface";

const products = [
  { title: "Практика дизайна", type: "Подписка · Месяц", price: "990 ₽" },
  {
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

export function Component({ empty }: IComponentProps) {
  const panel = settingsFormStyles.panel + " grid gap-4";
  const [type, setType] = useState("one_off");

  return (
    <div data-module="rbac" data-model="widget" data-variant={variant}>
      <WebsiteBuilderModuleWidget
        variant="content-ecommerce-default"
        title="Продукты для публикаций"
      >
        <div className="grid gap-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              Профиль автора ·{" "}
              <strong className="text-foreground">Мария Волкова</strong>
            </p>
            <Button
              type="button"
              variant="outline"
              className={settingsFormStyles.secondary}
            >
              Мои публикации
            </Button>
          </div>
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <section className={panel}>
              <h3 className={settingsFormStyles.title}>Продукты профиля</h3>
              {empty ? (
                <p className="text-sm text-muted-foreground">
                  У этого профиля пока нет продуктов для публикаций.
                </p>
              ) : (
                <ul className="grid gap-2">
                  {products.map((product) => (
                    <li
                      key={product.title}
                      className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border p-3 text-sm"
                    >
                      <span className="grid size-10 place-items-center rounded-xl bg-muted">
                        <Ticket aria-hidden="true" className="size-5" />
                      </span>
                      <span className="grid gap-1">
                        <span className="font-semibold">{product.title}</span>
                        <span className="text-muted-foreground">
                          {product.type}
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {product.price}
                        </span>
                      </span>
                      <ChevronRight
                        className="size-4 text-muted-foreground"
                        aria-hidden="true"
                      />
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
                      Создать продукт
                    </h3>
                    <p className={settingsFormStyles.description}>
                      Один продукт может открывать доступ к нескольким статьям
                      этого профиля.
                    </p>
                  </div>
                  <ProductSelect
                    label="Магазин"
                    defaultValue="volkova"
                    options={[{ value: "volkova", label: "Студия Волковой" }]}
                  />
                  <label className={settingsFormStyles.label}>
                    Название продукта
                    <Input className={settingsFormStyles.field} />
                  </label>
                  <label className={settingsFormStyles.label}>
                    Описание продукта
                    <Textarea
                      className={settingsFormStyles.textarea}
                      rows={3}
                    />
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className={settingsFormStyles.label}>
                      Цена
                      <Input
                        className={settingsFormStyles.field}
                        inputMode="decimal"
                      />
                    </label>
                    <ProductSelect
                      label="Валюта"
                      defaultValue="rub"
                      options={[{ value: "rub", label: "Рубль ₽" }]}
                    />
                    <ProductSelect
                      label="Тип покупки"
                      defaultValue="one_off"
                      onValueChange={setType}
                      options={[
                        { value: "one_off", label: "Разовая покупка" },
                        { value: "subscription", label: "Подписка" },
                      ]}
                    />
                    {type === "subscription" && (
                      <ProductSelect
                        label="Период подписки"
                        defaultValue="month"
                        options={[
                          { value: "week", label: "Неделя" },
                          { value: "month", label: "Месяц" },
                          { value: "year", label: "Год" },
                        ]}
                      />
                    )}
                  </div>
                  <Button
                    type="button"
                    className={settingsFormStyles.primary + " justify-self-end"}
                  >
                    Создать продукт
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
