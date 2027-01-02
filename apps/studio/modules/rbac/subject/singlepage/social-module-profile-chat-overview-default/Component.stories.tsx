import { Component as Subject } from "../..";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { studioAccount } from "../me/account/fixture";
const meta = {
  id: "modules-rbac-models-subject-singlepage-social-module-profile-chat-overview-default",
  title: "Modules/RBAC/Subject/Singlepage/Me/Social/Profile/Chat/Overview",
  component: Subject,
  args: {
    variant: "social-module-profile-chat-overview-default",
    id: studioAccount.subject.id,
    language: "en",
  },
} satisfies Meta<
  Extract<
    React.ComponentProps<typeof Subject>,
    { variant: "social-module-profile-chat-overview-default" }
  >
>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
export const AccessDenied: Story = { args: { denied: true } };
