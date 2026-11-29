import type { IModel } from "@sps/rbac/models/widget/sdk/model";
import type {
  IAgentServicesCatalog,
  IAgentServicesConversations,
  ICustomerWorkView,
  IModel as ISubject,
} from "@sps/rbac/models/subject/sdk/model";
import type {
  IComponentProps as IParent,
  IComponentPropsExtended as IParentExtended,
} from "@sps/shared-frontend-components/singlepage/default/interface";

export const variant = "framework-service-consultant" as const;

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

export type TServiceIntent =
  | { operation: "open-consultation"; productId?: string }
  | { operation: "order-service"; productId: string };

export type TConsultantScreen =
  | { kind: "menu" | "catalog" | "orders" }
  | { kind: "service"; productId: string }
  | { kind: "sign-in"; next: TServiceIntent | "orders" }
  | {
      kind: "thread";
      subjectId: string;
      chatId: ICustomerWorkView["chatId"];
      threadId: ICustomerWorkView["threadId"];
    };

export interface IConsultantReaderProps extends IContentProps {
  subject?: ISubject;
  screen: TConsultantScreen | null;
  onScreenChange: (screen: TConsultantScreen) => void;
}

export interface IConsultantMenuProps extends IConsultantReaderProps {
  catalog?: IAgentServicesCatalog;
  catalogPending: boolean;
  retryCatalog: () => void;
  conversations?: IAgentServicesConversations;
  conversationsPending: boolean;
  retryConversations: () => void;
}

export interface IConsultantThreadProps extends IContentProps {
  subject: ISubject;
  chatId: string;
  threadId: string;
  onOrderThreadOpen: (
    order: Pick<ICustomerWorkView, "chatId" | "threadId">,
  ) => void;
}
