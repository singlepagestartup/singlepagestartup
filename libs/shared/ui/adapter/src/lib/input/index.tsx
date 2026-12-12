"use client";

import { Checkbox } from "@sps/shared-ui-shadcn/checkbox";
import { DatePicker } from "@sps/shared-ui-shadcn/date";
import { DateTimePicker } from "@sps/shared-ui-shadcn/datetime";
import { FileInputRoot } from "@sps/shared-ui-shadcn/file-input";
import { FormControl } from "@sps/shared-ui-shadcn/form";
import { Input } from "@sps/shared-ui-shadcn/input";
import { Label } from "@sps/shared-ui-shadcn/label";
import { MultipleFilesInput } from "@sps/shared-ui-shadcn/multiple-files-input";
import { RadioGroup, RadioGroupItem } from "@sps/shared-ui-shadcn/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@sps/shared-ui-shadcn/select";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@sps/shared-ui-shadcn/toggle-group";
import { IComponentProps } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { TipTap } from "../tiptap";
import { Component as SelectWithSearch } from "./select-with-search/Component";

const Placeholder = () => {
  return (
    <div className="absolute inset-0 flex items-center justify-center">
      Select file
    </div>
  );
};

export const Component = (props: IComponentProps) => {
  if (
    props.type === "text" ||
    props.type === "email" ||
    props.type === "password"
  ) {
    const value =
      typeof props.field.value === "string" ? props.field.value : "";
    return (
      <FormControl>
        <Input
          placeholder={props.placeholder}
          disabled={props.disabled}
          {...props.field}
          value={
            props.type === "email" ? value || props.suggestedEmail || "" : value
          }
          type={props.type}
          autoComplete={props.type === "email" ? "email" : undefined}
          className={props.className}
        />
      </FormControl>
    );
  }

  if (props.type === "tiptap") {
    return (
      <FormControl>
        <TipTap
          placeholder={props.placeholder}
          disabled={props.disabled}
          label={typeof props.label === "string" ? props.label : undefined}
          emptyValue={props.emptyValue}
          {...props.field}
          form={props.form}
          className={props.className}
          editable={true}
        />
      </FormControl>
    );
  }

  if (props.type === "textarea") {
    return (
      <FormControl>
        <textarea
          {...props.field}
          value={props.field.value ?? ""}
          placeholder={props.placeholder}
          disabled={props.disabled}
          rows={props.rows}
          className={cn(
            "flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
            props.className,
          )}
        />
      </FormControl>
    );
  }

  if (props.type === "file") {
    if (props.multiple === true) {
      return (
        <FormControl>
          <MultipleFilesInput
            placeholder={props.placeholder}
            disabled={props.disabled}
            {...props.field}
            form={props.form}
            multiple={true}
            className={props.className}
          >
            <Placeholder />
            <div className="bg-green-300 p-3 opacity-10"></div>
          </MultipleFilesInput>
        </FormControl>
      );
    }

    return (
      <FormControl>
        <FileInputRoot
          placeholder={props.placeholder}
          disabled={props.disabled}
          {...props.field}
          form={props.form}
          className={props.className}
        >
          <Placeholder />
          <div className="bg-green-300 p-3 opacity-10"></div>
        </FileInputRoot>
      </FormControl>
    );
  }

  if (props.type === "number") {
    return (
      <FormControl>
        <Input
          placeholder={props.placeholder}
          disabled={props.disabled}
          type="number"
          {...props.field}
          value={
            typeof props.field.value === "number" && !isNaN(props.field.value)
              ? props.field.value
              : ""
          }
          min={props.min}
          max={props.max}
          step={props.step}
          className={props.className}
          onChange={(event) => {
            const value = event.target.value === "" ? "" : +event.target.value;
            props.field.onChange(value);
          }}
        />
      </FormControl>
    );
  }

  if (props.type === "date") {
    return (
      <FormControl>
        <DatePicker
          {...props.field}
          placeholder={props.placeholder}
          disabled={props.disabled ?? props.field.disabled}
          className={props.className}
        />
      </FormControl>
    );
  }

  if (props.type === "datetime") {
    return (
      <FormControl>
        <DateTimePicker
          {...props.field}
          placeholder={props.placeholder}
          value={props.field.value}
          onChange={(value) => props.field.onChange(new Date(value))}
          onClear={() => props.field.onChange(null)}
          onInvalid={() => props.field.onChange(new Date(NaN))}
          className={props.className}
        />
      </FormControl>
    );
  }

  if (props.type === "checkbox") {
    return (
      <FormControl>
        <Checkbox
          {...props.field}
          className={props.className}
          checked={props.field.value}
          onCheckedChange={props.field.onChange}
        />
      </FormControl>
    );
  }

  if (props.type === "select") {
    return (
      <Select
        onValueChange={props.field.onChange}
        value={
          typeof props.field.value === "string"
            ? props.field.value
            : (props.field.value?.id ?? "")
        }
        disabled={props.disabled}
      >
        <FormControl>
          <SelectTrigger className={props.className}>
            <SelectValue placeholder={props.placeholder} />
          </SelectTrigger>
        </FormControl>
        <SelectContent className={props.selectContentClassName}>
          {props.options.map((option, index) => {
            return (
              <SelectItem
                key={
                  typeof option[0] === "string"
                    ? option[0]
                    : (option[0]?.id ?? index)
                }
                value={option[0]}
                className={props.selectItemClassName}
              >
                {option[2]
                  ? typeof option[2] === "function"
                    ? option[2](option)
                    : option[2]
                  : option[1]}
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
    );
  }

  if (props.type === "select-with-search") {
    return <SelectWithSearch {...props} />;
  }

  if (props.type === "radio") {
    return (
      <RadioGroup
        onValueChange={props.field.onChange}
        defaultValue={props.field.value}
        disabled={props.disabled}
        className={props.className}
      >
        {props.options.map((option, index) => {
          return (
            <div key={index} className={props.itemClassName}>
              <RadioGroupItem
                value={option[0]}
                id={option[0]}
                className={props.radioGroupItemClassName}
              />
              <Label htmlFor={option[0]} className={props.labelClassName}>
                {option[2]
                  ? typeof option[2] === "function"
                    ? option[2](option)
                    : option[2]
                  : option[1]}
              </Label>
            </div>
          );
        })}
      </RadioGroup>
    );
  }

  if (props.type === "toggle-group") {
    return (
      <ToggleGroup
        type="single"
        onValueChange={props.field.onChange}
        defaultValue={props.field.value}
        disabled={props.disabled}
        className={props.className}
      >
        {props.options.map((option, index) => {
          return (
            <ToggleGroupItem
              key={index}
              className={props.itemClassName}
              value={option[0]}
            >
              {option[2]
                ? typeof option[2] === "function"
                  ? option[2](option)
                  : option[2]
                : option[1]}
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>
    );
  }

  return <div>Unknown input type</div>;
};
