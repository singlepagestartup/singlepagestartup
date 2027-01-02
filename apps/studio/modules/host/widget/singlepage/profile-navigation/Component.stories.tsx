import {
  profileLayout,
  profileNavigation,
} from "../../../../host/page/singlepage/framework/profile";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Model } from "../..";
import type { IComponentProps } from "./interface";
const meta = {
  id: "modules-host-models-widget-singlepage-profile-navigation",
  title: "Modules/Host/Widget/Singlepage/Profile Navigation",
  component: Model,
  parameters: { layout: "fullscreen" },
  args: {
    widgetsToExternalWidgets: profileLayout.widgetsToExternalWidgets,
    ...profileNavigation("/rbac/subjects/settings", "en"),
    variant: "profile-navigation",
    language: "en",
    activePath: "/rbac/subjects/settings",
  },
} satisfies Meta<IComponentProps & { variant: "profile-navigation" }>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
