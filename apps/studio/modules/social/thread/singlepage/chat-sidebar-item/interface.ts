export const variant = "chat-sidebar-item";

export interface IThreadListItemProps {
  variant?: "chat-sidebar-item";
  data?: { id: string };
  id: string;
  name: string;
  topic?: boolean;
  selected: boolean;
  onSelect: (id: string) => void;
}

type IVariantInputs = NonNullable<IThreadListItemProps>;

export interface IComponentProps extends Omit<IVariantInputs, "variant"> {
  variant?: "chat-sidebar-item";
}

export interface IComponentPropsExtended extends IComponentProps {}
