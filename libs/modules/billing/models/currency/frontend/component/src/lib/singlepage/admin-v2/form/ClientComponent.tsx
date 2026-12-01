"use client";

import { IComponentPropsExtended, variant, IModel } from "./interface";
import { api } from "@sps/billing/models/currency/sdk/client";
import { RateFetchFields, rateFetchFormSchema } from "./RateFetchFields";
import { useForm } from "react-hook-form";
import { FormField } from "@sps/ui-adapter";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  variants,
  insertSchema,
  currencyPrecision,
} from "@sps/billing/models/currency/sdk/model";
import { Component as ParentAdminForm } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import { randomWordsGenerator } from "@sps/shared-utils";
import {
  FormField as ControlledField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
  Input,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@sps/shared-ui-shadcn";
import { useEffect, useMemo, useState } from "react";

export function Component(props: IComponentPropsExtended) {
  const updateEntity = api.update();
  const createEntity = api.create();

  const { status } = useGetAdminFormState({
    updateEntity,
    createEntity,
  });

  const form = useForm<z.infer<typeof insertSchema>>({
    resolver: zodResolver(
      props.renderCurrencySources
        ? insertSchema
        : rateFetchFormSchema(props.language),
    ),
    defaultValues: {
      variant: props.data?.variant || "default",
      isDefault: props.data?.isDefault || false,
      minorUnitDigits: props.data?.minorUnitDigits ?? null,
      rateFetchEnabled: props.data?.rateFetchEnabled ?? false,
      rateFetchIntervalSeconds: props.data?.rateFetchIntervalSeconds ?? 86400,
      rateProvider: props.data?.rateProvider ?? null,
      rateQuoteCurrencyId: props.data?.rateQuoteCurrencyId ?? null,
      symbol: props.data?.symbol || "",
      slug: props.data?.slug || randomWordsGenerator({ type: "slug" }),
      title: props.data?.title || "",
    },
  });

  async function onSubmit(values: z.infer<typeof insertSchema>) {
    const data = props.renderCurrencySources
      ? {
          variant: values.variant,
          isDefault: values.isDefault,
          minorUnitDigits: values.minorUnitDigits,
          slug: values.slug,
          symbol: values.symbol,
          title: values.title,
        }
      : values;
    if (props.data?.id) {
      updateEntity.mutate({ id: props.data?.id, data });
      return;
    }

    createEntity.mutate({
      data,
    });
  }

  const relationSections = useMemo(() => {
    return [
      {
        id: "payment-intents-to-currencies",
        title: "Payment intents",
        render: props.paymentIntentsToCurrencies,
      },
    ].filter(
      (
        section,
      ): section is {
        id: string;
        title: string;
        render: NonNullable<typeof section.render>;
      } => Boolean(section.render),
    );
  }, [props.paymentIntentsToCurrencies]);

  const [activeMainTab, setActiveMainTab] = useState<"details" | "relations">(
    "details",
  );
  const [activeRelationTab, setActiveRelationTab] = useState(
    relationSections[0]?.id || "",
  );

  useEffect(() => {
    if (!relationSections.length) {
      setActiveRelationTab("");
      if (activeMainTab === "relations") {
        setActiveMainTab("details");
      }
      return;
    }

    if (!relationSections.some((section) => section.id === activeRelationTab)) {
      setActiveRelationTab(relationSections[0].id);
    }
  }, [relationSections, activeRelationTab, activeMainTab]);

  return (
    <ParentAdminForm<IModel, typeof variant>
      {...props}
      isServer={false}
      module="billing"
      form={form}
      id={props.data?.id}
      onSubmit={onSubmit}
      variant={props.variant}
      name="currency"
      status={status}
    >
      <Tabs
        value={activeMainTab}
        onValueChange={(value) => {
          setActiveMainTab(value as "details" | "relations");
        }}
        className="-mt-6"
      >
        <div className="-mx-6 border-b border-border bg-slate-50 px-6 py-4">
          <TabsList className="h-auto w-fit justify-start rounded-md border border-slate-300 bg-slate-100 p-1">
            <TabsTrigger
              value="details"
              className="w-full rounded px-4 py-2 text-base data-[state=active]:bg-white"
            >
              Details
            </TabsTrigger>
            <TabsTrigger
              value="relations"
              className="w-full rounded px-4 py-2 text-base data-[state=active]:bg-white"
              disabled={!relationSections.length}
            >
              Relations
              <span className="ml-2 rounded-md border border-slate-300 bg-white px-2 py-0.5 text-sm">
                {relationSections.length}
              </span>
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="details" className="mt-0 pt-6">
          <div className="flex flex-col gap-6">
            <FormField
              ui="shadcn"
              type="text"
              name="symbol"
              label="Symbol"
              form={form}
              placeholder="Type symbol"
            />

            <FormField
              ui="shadcn"
              type="text"
              name="slug"
              label="Slug"
              form={form}
              placeholder="Type slug"
            />

            <FormField
              ui="shadcn"
              type="text"
              name="title"
              label="Title"
              form={form}
              placeholder="Type title"
            />

            <FormField
              ui="shadcn"
              type="checkbox"
              name="isDefault"
              label="Is default"
              form={form}
            />

            <ControlledField
              control={form.control}
              name="minorUnitDigits"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {props.language === "ru"
                      ? "Знаков после запятой"
                      : "Decimal places"}
                  </FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      type="number"
                      min={0}
                      max={18}
                      step={1}
                      placeholder={String(
                        currencyPrecision(props.data?.slug ?? ""),
                      )}
                      value={field.value ?? ""}
                      onChange={(e) =>
                        field.onChange(
                          e.target.value === "" ? null : e.target.valueAsNumber,
                        )
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {props.renderCurrencySources ? (
              !props.data?.id ? (
                <p className="text-sm">
                  {props.language === "ru"
                    ? "Сохраните валюту, чтобы настроить источники курсов."
                    : "Save the currency to configure rate sources."}
                </p>
              ) : (
                props.renderCurrencySources(props.data.id)
              )
            ) : (
              <RateFetchFields
                form={form}
                currencyId={props.data?.id}
                language={props.language}
              />
            )}

            <FormField
              ui="shadcn"
              type="select"
              label="Variant"
              name="variant"
              form={form}
              placeholder="Select variant"
              options={variants.map((variant) => [variant, variant])}
            />
          </div>
        </TabsContent>

        <TabsContent value="relations" className="mt-0 pt-6">
          {relationSections.length ? (
            <Tabs
              value={activeRelationTab}
              onValueChange={(value) => {
                setActiveRelationTab(value);
              }}
              className="space-y-4"
            >
              <TabsList className="h-auto w-fit justify-start rounded-md border border-slate-300 bg-slate-100 p-1">
                {relationSections.map((section) => (
                  <TabsTrigger
                    key={section.id}
                    value={section.id}
                    className="w-full rounded px-4 py-2 text-base data-[state=active]:bg-white"
                  >
                    {section.title}
                  </TabsTrigger>
                ))}
              </TabsList>

              {relationSections.map((section) => (
                <TabsContent
                  key={section.id}
                  value={section.id}
                  className="mt-0"
                >
                  <div className="rounded-xl border border-slate-300 bg-slate-100 p-5">
                    {section.render({
                      data: props.data,
                      isServer: false,
                    })}
                  </div>
                </TabsContent>
              ))}
            </Tabs>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-sm text-muted-foreground">
              No relations configured for this model.
            </div>
          )}
        </TabsContent>
      </Tabs>
    </ParentAdminForm>
  );
}
