import { websiteArgs, websiteControls } from "../website/story";
import { Component as Layout } from "../..";
import type { Meta, StoryObj } from "@storybook/react";

const meta = {
  id: "modules-host-models-layout-singlepage-website",
  title: "Modules/Host/Layout/Singlepage/Website",
  component: Layout,
  parameters: { layout: "fullscreen" },
  args: { ...websiteArgs, variant: "website" },
  argTypes: websiteControls,
} satisfies Meta<
  Extract<React.ComponentProps<typeof Layout>, { variant: "website" }>
>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
export const Authenticated: StoryObj<typeof meta> = {
  args: { signedIn: true },
};
