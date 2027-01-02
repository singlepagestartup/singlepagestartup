import type { Transaction } from "../../../wallet/fixtures";
export const variant = "money-list" as const;
export interface IComponentProps {
  records?: Transaction[];
  language: "ru" | "en";
  exchange?: boolean;
  onOpen: (id: string, source: HTMLButtonElement) => void;
  description?: string;
  action?: { label: string; onClick: () => void };
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
