export const variant = "deposit-option" as const;

export interface IComponentProps {
  variant?: typeof variant;
  wallet: { id: string; title: string };
  name: string;
  checked?: boolean;
  onSelect?: (id: string) => void;
  balance: string;
}
export interface IComponentPropsExtended extends IComponentProps {}
