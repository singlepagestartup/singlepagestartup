import type { JSONContent } from "@tiptap/core";
import type { ISearchSelectOption } from "@sps/shared-ui-shadcn/select/SearchMultiSelect";

export type TLocale = "ru" | "en";
export interface IText {
  title: string;
  summary: string;
}

export interface ISection {
  id: string;
  placementId?: string;
  kind: "text" | "photo" | "video" | "slider" | "file" | "divider";
  body?: Partial<Record<TLocale, string | JSONContent>>;
  media?: { id: string; name: string }[];
  caption?: Partial<Record<TLocale, string>>;
  removed?: boolean;
  protected?: boolean;
}

export interface IPublication {
  id?: string;
  draft: Record<TLocale, IText>;
  access: "public" | "private" | "paid";
  published: boolean;
  slug?: string;
  coverId?: string;
  seo?: Partial<Record<TLocale, { title?: string; description?: string }>>;
  sections: ISection[];
  selected?: ISearchSelectOption[];
}

export const variant = "subject-me-blog-module-publication-editor" as const;
export interface IComponentProps {
  variant?: typeof variant;
  empty?: boolean;
  author?: string;
  initial?: IPublication;
  photos?: Map<string, string>;
  products?: ISearchSelectOption[];
  onSave?: (value: IPublication) => void;
  saveError?: boolean;
  onDelete?: () => void;
  onBack?: () => void;
  language?: TLocale;
}
export interface IComponentPropsExtended extends IComponentProps {}
