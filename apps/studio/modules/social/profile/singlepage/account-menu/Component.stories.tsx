import { accountNavigation } from "../../../../host/page/singlepage/framework/navigation";
import { Component as Profile } from "../../index";
import { studioAccount } from "../../../../rbac/subject/singlepage/me/account/fixture";
import type { IAccountMenuProps } from "./interface";
import type { Meta, StoryObj } from "@storybook/react";
function Component(props: IAccountMenuProps) {
  return (
    <Profile
      {...accountNavigation(props.language ?? "ru")}
      {...props}
      variant="account-menu"
    />
  );
}
const meta = {
  id: "modules-social-models-profile-singlepage-account-menu",
  title: "Modules/Social/Profile/Singlepage/Account/Menu",
  component: Component,
  parameters: { layout: "centered" },
  args: { data: studioAccount.profile },
} satisfies Meta<typeof Component>;
export default meta;
export const Default: StoryObj<typeof meta> = {};
