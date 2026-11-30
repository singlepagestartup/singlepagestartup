"use client";

import { useId } from "react";
import { useWatch, type UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { FormField } from "@sps/ui-adapter";
import {
  FormControl,
  FormField as ControlledField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
} from "@sps/shared-ui-shadcn";
import { translate } from "@sps/shared-configuration";
import { api } from "@sps/billing/models/currency/sdk/client";
import {
  type IModel,
  insertSchema,
} from "@sps/billing/models/currency/sdk/model";
import singlepageLabels from "@sps/billing/models/currency/sdk/model/src/lib/singlepage/rate-fetch-labels.json";
import startupLabels from "@sps/billing/models/currency/sdk/model/src/lib/startup/rate-fetch-labels.json";
import { Component as SelectInput } from "@sps/shared-frontend-components/singlepage/admin-v2/select-input/ClientComponent";
import { type IComponentPropsExtended } from "../select-input/interface";

interface IRateFetchFieldsProps {
  form: UseFormReturn<z.infer<typeof insertSchema>>;
  currencyId?: string;
  language?: string;
}

function rateLabel(language: string, key: keyof typeof singlepageLabels.en) {
  return translate(singlepageLabels, startupLabels, language, key);
}

export function rateFetchFormSchema(language = "en") {
  return insertSchema.superRefine((currency, context) => {
    if (currency.rateFetchEnabled && !currency.rateQuoteCurrencyId) {
      context.addIssue({
        code: "custom",
        path: ["rateQuoteCurrencyId"],
        message: rateLabel(language, "chooseQuote"),
      });
    }
    if (currency.rateFetchEnabled && !currency.rateProvider) {
      context.addIssue({
        code: "custom",
        path: ["rateProvider"],
        message: rateLabel(language, "sourcePlaceholder"),
      });
    }
  });
}

function QuoteSelect(props: IComponentPropsExtended) {
  return (
    <SelectInput<IModel, typeof props.variant>
      {...props}
      type="model"
      module="billing"
      name="currency"
      renderField="slug"
    />
  );
}

export function RateFetchFields({
  form,
  currencyId,
  language = "en",
}: IRateFetchFieldsProps) {
  const sourceListId = useId();
  const enabled = useWatch({ control: form.control, name: "rateFetchEnabled" });
  const label = (key: keyof typeof singlepageLabels.en) =>
    rateLabel(language, key);

  return (
    <>
      <FormField
        ui="shadcn"
        form={form}
        name="rateFetchEnabled"
        type="checkbox"
        label={label("enabled")}
      />
      {enabled && (
        <>
          <SelectInput<IModel, "admin-v2-select-input">
            isServer={false}
            variant="admin-v2-select-input"
            form={form}
            formFieldName="rateQuoteCurrencyId"
            renderField="slug"
            searchField="slug"
            apiProps={
              currencyId
                ? {
                    params: {
                      filters: {
                        and: [
                          { column: "id", method: "ne", value: currencyId },
                        ],
                      },
                    },
                  }
                : undefined
            }
            api={api}
            Component={QuoteSelect}
            label={label("quote")}
          />
          <ControlledField
            control={form.control}
            name="rateProvider"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{label("provider")}</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    list={sourceListId}
                    value={field.value ?? ""}
                    placeholder={label("sourceHint")}
                    onChange={(event) =>
                      field.onChange(event.target.value || null)
                    }
                  />
                </FormControl>
                <datalist id={sourceListId}>
                  <option value="simulated">{label("simulated")}</option>
                </datalist>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            ui="shadcn"
            form={form}
            name="rateFetchIntervalSeconds"
            type="number"
            min={60}
            step={1}
            label={label("interval")}
          />
        </>
      )}
    </>
  );
}
