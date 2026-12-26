"use client";

import type { JSONContent } from "@tiptap/core";
import type { LucideIcon } from "lucide-react";
import { forwardRef, lazy, Suspense, type ChangeEventHandler } from "react";
import type { ControllerRenderProps, UseFormReturn } from "react-hook-form";
import { TipTapContent, type ITipTapContentProps } from "./content";
import type { TResolvePhotoSrc } from "./photo-source";

export type ITipTapEditableProps = {
  value: string;
  name: string;
  form: UseFormReturn<any>;
  placeholder?: string;
  label?: string;
  disabled?: boolean;
  emptyValue?: string;
  className?: string;
  editable: boolean;
  field: ControllerRenderProps<any, string>;
  onChange?: ChangeEventHandler<any>;
};

export type ITipTapProps = ITipTapEditableProps | ITipTapContentProps;

export interface ITipTapBlockAction {
  id: string;
  label: string;
  Icon?: LucideIcon;
  onSelect: () => void;
}

export interface ITipTapEditorProps {
  value: string | JSONContent | JSONContent[];
  className?: string;
  appearance?: "inline";
  contentClassName?: string;
  language?: string;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  allowCopyButton?: boolean;
  autoFocus?: boolean;
  blockMenu?: boolean | "custom";
  onInsertPhoto?: (file: File) => string | undefined;
  onInsertVideo?: (file: File) => string | undefined;
  onInsertSlides?: (files: File[]) => string[] | undefined;
  onPhotoError?: (message: string) => void;
  blockActions?: ITipTapBlockAction[];
  resolvePhotoSrc?: TResolvePhotoSrc;
  onValueChange: (value: string, empty: boolean) => void;
}

const LazyEditor = lazy(() =>
  import("./editor").then(({ TipTapEditor }) => ({ default: TipTapEditor })),
);
const LazyEditable = lazy(() =>
  import("./editor").then(({ TipTapEditable }) => ({
    default: TipTapEditable,
  })),
);

export function TipTapEditor(props: ITipTapEditorProps) {
  return (
    <Suspense fallback={null}>
      <LazyEditor {...props} />
    </Suspense>
  );
}

export const TipTapEditable = forwardRef<
  HTMLInputElement,
  ITipTapEditableProps
>(function TipTapEditable(props, ref) {
  return (
    <Suspense fallback={null}>
      <LazyEditable {...props} ref={ref} />
    </Suspense>
  );
});

export const TipTap = forwardRef<HTMLInputElement, ITipTapProps>(
  (props: ITipTapProps, ref) => {
    if ("editable" in props) {
      return <TipTapEditable {...props} ref={ref} />;
    }

    return (
      <TipTapContent
        className={props.className}
        typography={props.typography}
        value={props.value}
        resolvePhotoSrc={props.resolvePhotoSrc}
        sliders={props.sliders}
        protectedBlocks={props.protectedBlocks}
        downloads={props.downloads}
        language={props.language}
        ref={ref}
      />
    );
  },
);
