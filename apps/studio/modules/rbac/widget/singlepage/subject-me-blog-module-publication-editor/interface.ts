import type { JSONContent } from "@tiptap/core";
import type { ISearchSelectOption } from "@sps/shared-ui-shadcn/select/SearchMultiSelect";

export interface IText {
  title: string;
  summary: string;
  body: string | JSONContent;
}

export interface ISection extends IText {
  id: string;
  kind: "text" | "slider" | "features" | "buttons" | "media" | "logotype";
  items: string[];
  removed?: boolean;
  protected?: boolean;
}

export interface IPublication {
  draft: Record<"ru" | "en", IText>;
  access: "public" | "private" | "paid";
  published: boolean;
  bodyLocked?: boolean;
  slug?: string;
  coverId?: string;
  seo?: Partial<Record<"ru" | "en", { title?: string; description?: string }>>;
  sections?: ISection[];
  selected?: ISearchSelectOption[];
  files?: { id: string; name: string }[];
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
  language?: "en" | "ru";
}
export interface IComponentPropsExtended extends IComponentProps {}
