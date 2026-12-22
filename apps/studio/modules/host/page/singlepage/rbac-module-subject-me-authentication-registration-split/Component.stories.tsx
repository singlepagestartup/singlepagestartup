import {
  AccountPreview,
  type IAccountPreviewProps,
} from "../../AccountPreview";
import { studioAccount } from "../../../../rbac/subject/singlepage/me/account/fixture";
import type { Meta, StoryObj } from "@storybook/react";
type IPageStoryProps = Pick<IAccountPreviewProps, "signedIn" | "account">;
function Component(props: IPageStoryProps) {
  return (
    <AccountPreview
      {...props}
      initialHref="/rbac/subject/authentication/email-and-password/registration"
    />
  );
}
const meta = {
  id: "modules-host-models-page-singlepage-rbac-module-subject-me-authentication-registration-split",
  title:
    "Modules/Host/Page/Singlepage/rbac-module-subject-me-authentication-registration-split",
  component: Component,
  parameters: { layout: "fullscreen" },
  args: {
    signedIn: false,
    account: studioAccount,
  },
  argTypes: {
    signedIn: { control: "boolean" },
    account: { control: "object" },
  },
} satisfies Meta<typeof Component>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
