import type { ISpsComponentBase } from "@sps/ui-adapter";
import type { IAuthorDetail } from "@sps/social/models/profile/sdk/model";
import type { IProps } from "@sps/social/models/profile/sdk/server";

export const variant = "author-overview-default" as const;
export interface IComponentProps extends ISpsComponentBase {
  variant: typeof variant;
  profileId?: string;
  data?: IAuthorDetail;
  dataSource?: "api" | "props";
  apiProps?: Pick<IProps["IAuthorFindByIdProps"], "options">;
}
export interface IComponentPropsExtended extends IComponentProps {
  data: IAuthorDetail;
}
