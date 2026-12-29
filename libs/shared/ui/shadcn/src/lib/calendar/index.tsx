"use client";

import * as React from "react";
import type { DayPickerProps } from "react-day-picker";

import { buttonVariants } from "../button";
import { cn } from "@sps/shared-frontend-client-utils/cn";

const DayPicker = React.lazy(() =>
  import(/* webpackChunkName: "calendar" */ "react-day-picker").then(
    ({ DayPicker }) => ({ default: DayPicker }),
  ),
);

const navigationButtonClassName = cn(
  buttonVariants({ variant: "outline" }),
  "size-8 p-0 aria-disabled:cursor-default aria-disabled:opacity-50",
);

function Calendar({
  className,
  classNames,
  hideNavigation,
  navLayout,
  showOutsideDays = true,
  ...props
}: DayPickerProps) {
  const grid = (
    <DayPicker
      hideNavigation={hideNavigation}
      navLayout={navLayout}
      showOutsideDays={showOutsideDays}
      className={cn("w-full min-w-0", className)}
      classNames={{
        months: "relative flex flex-wrap items-start gap-4",
        month: "relative flex min-w-0 flex-[1_1_15rem] flex-col gap-2",
        month_caption: cn(
          "flex min-h-8 min-w-0 items-center text-sm",
          !hideNavigation &&
            (navLayout === "around" ? "justify-center px-9" : "pe-18"),
        ),
        caption_label: "font-medium wrap-anywhere",
        nav: "absolute end-0 top-0 z-10 flex items-center gap-1",
        button_previous: cn(
          navigationButtonClassName,
          navLayout === "around" && "absolute start-0 top-0",
        ),
        button_next: cn(
          navigationButtonClassName,
          navLayout === "around" && "absolute end-0 top-0",
        ),
        chevron: "size-4 fill-current",
        month_grid: "w-full table-fixed border-separate border-spacing-0",
        weekday: "h-8 text-center text-xs font-normal text-muted-foreground",
        week_number_header: "text-center text-xs text-muted-foreground",
        week_number: "text-center text-xs font-normal text-muted-foreground",
        day: "relative h-9 p-0 text-center text-sm focus-within:z-10",
        day_button: cn(
          buttonVariants({ variant: "ghost" }),
          "h-8 w-[calc(100%-0.25rem)] border border-input p-0 font-normal hover:border-primary hover:bg-primary hover:text-primary-foreground focus-visible:ring-inset aria-disabled:opacity-50",
        ),
        range_start: "rounded-s-md bg-accent",
        range_end: "rounded-e-md bg-accent",
        range_middle:
          "day-range-middle bg-accent text-accent-foreground [&>button]:border-transparent",
        selected:
          "[&:not(.day-range-middle)>button]:border-primary [&:not(.day-range-middle)>button]:bg-primary [&:not(.day-range-middle)>button]:text-primary-foreground",
        today:
          "[&>button]:font-medium [&:not([data-selected])>button]:border-primary",
        outside: "text-muted-foreground",
        disabled: "text-muted-foreground",
        hidden: "invisible",
        ...classNames,
      }}
      {...props}
    />
  );

  return (
    <React.Suspense
      fallback={<div aria-busy="true" className={cn("min-h-72", className)} />}
    >
      {grid}
    </React.Suspense>
  );
}

export { Calendar };
