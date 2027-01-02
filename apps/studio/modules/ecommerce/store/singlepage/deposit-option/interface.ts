export const variant = "deposit-option" as const;

export interface IComponentProps {
  variant?: typeof variant;
  store: { id: string; title: string };
  name: string;
  checked?: boolean;
  onSelect?: (id: string) => void;
}
export interface IComponentPropsExtended extends IComponentProps {}
