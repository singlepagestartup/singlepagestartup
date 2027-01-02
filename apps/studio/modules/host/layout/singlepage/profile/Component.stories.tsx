import {
  profileLayout,
  profileNavigation,
} from "../../../../host/page/singlepage/framework/profile";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component as Model } from "../..";
import type { IComponentProps } from "./interface";
const meta = {
  id: "modules-host-models-layout-singlepage-profile",
  title: "Modules/Host/Layout/Singlepage/Profile",
  component: Model,
  parameters: { layout: "fullscreen" },
  args: {
    ...profileLayout,
    ...profileNavigation("/rbac/subjects/settings", "en"),
    variant: "profile",
    language: "en",
    activePath: "/rbac/subjects/settings",
    children: <h1 className="text-3xl font-semibold">Account</h1>,
  },
} satisfies Meta<IComponentProps & { variant: "profile" }>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
