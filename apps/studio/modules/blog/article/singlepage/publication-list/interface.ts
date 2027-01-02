import type { RefObject } from "react";
import type { IArticle } from "./fixtures";
export const variant = "publication-list" as const;
export interface IComponentProps {
  language: "en" | "ru";
  loading: boolean;
  items: IArticle[];
  rows?: RefObject<Map<string, HTMLButtonElement>>;
  onSelect: (id: string) => void;

  variant?: typeof variant;
}
export interface IComponentPropsExtended extends IComponentProps {}
