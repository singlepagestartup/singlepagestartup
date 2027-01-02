import { studioAccount } from "../../../../rbac/subject/singlepage/me/account/fixture";
import { Component as Page } from "../..";
import type { Meta, StoryObj } from "@storybook/react";

const meta = {
  id: "modules-host-models-page-singlepage-social-module-profile-slug-author",
  title: "Modules/Host/Page/Singlepage/Social/Profile/Author",
  component: Page,
  parameters: {
    layout: "fullscreen",
  },
  args: {
    variant: "social-module-profile-slug-author",
    authorSlug: "studio-author",
  },
  argTypes: { authorSlug: { control: "text" } },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Page>,
    { variant: "social-module-profile-slug-author" }
  >
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Profile: Story = {
  args: { authorSlug: studioAccount.subject.slug, language: "en" },
};
