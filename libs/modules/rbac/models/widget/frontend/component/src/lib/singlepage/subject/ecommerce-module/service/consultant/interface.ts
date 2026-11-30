import type { IModel } from "@sps/rbac/models/widget/sdk/model";
import type { IModel as ISubject } from "@sps/rbac/models/subject/sdk/model";
import type { IComponentProps as ISubjectProps } from "@sps/rbac/models/subject/frontend/component";
import type {
  IComponentProps as IParent,
  IComponentPropsExtended as IParentExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";

export const variant =
  "subject-ecommerce-module-service-consultant-default" as const;

export interface IComponentProps extends IParent<IModel, typeof variant> {
  language?: string;
}

export interface IComponentPropsExtended extends IParentExtended<
  IModel,
  typeof variant,
  IComponentProps
> {}

export interface IContentProps {
  language: string;
}

export interface IConsultantReaderProps extends IContentProps {
  subject: ISubject;
}

export interface IConsultantThreadProps extends IConsultantReaderProps {
  chatId: string;
  threadId: string;
  dialog: NonNullable<
    Extract<
      ISubjectProps,
      { variant: "social-module-profile-chat-message-list-default" }
    >["dialog"]
  >;
}
