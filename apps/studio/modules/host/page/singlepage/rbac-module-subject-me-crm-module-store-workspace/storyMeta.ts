import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ComponentProps } from "react";
import { Component as Page } from "../..";

// Storybook indexes each folder by its literal title. The shared ID and
// unique export names keep links from the Host router and bookmarks stable.
export const storeMeta = {
  component: Page,
  argTypes: {
    storeId: { control: false },
  },
  parameters: { layout: "fullscreen" },
  args: {
    language: "en",
    variant: "rbac-module-subject-me-crm-module-store-workspace",
  },
} satisfies Meta<
  Extract<
    ComponentProps<typeof Page>,
    { variant: "rbac-module-subject-me-crm-module-store-workspace" }
  >
>;
export type StoreStory = StoryObj<typeof storeMeta>;
