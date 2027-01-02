export const variant = "publication-filter" as const;
export interface IComponentProps {
  language: "en" | "ru";
  stores: { id: string; ru: string; en: string }[];
  value: string;
  onChange: (value: string) => void;
  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
