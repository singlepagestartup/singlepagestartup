export const variant = "employee-payout" as const;
export interface IComponentProps {
  variant?: typeof variant;
  id: string;
  language: "en" | "ru";
  hasFundingBank: boolean;
}
export interface IComponentPropsExtended extends IComponentProps {}
