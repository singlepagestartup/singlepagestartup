export type Block = {
  id: string;
  type: "content-feature-split" | "content-default" | "content-rich";
  title: string;
  body: string;
  image?: string;
};

export const variant = "store-editor" as const;
export interface IComponentProps {
  value: Block[];
  onChange: (items: Block[]) => void;
  en: boolean;

  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
