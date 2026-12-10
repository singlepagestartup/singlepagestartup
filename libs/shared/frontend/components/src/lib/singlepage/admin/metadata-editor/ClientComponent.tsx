"use client";

import { MetadataEditor as Editor } from "@sps/ui-adapter/metadata-editor";
import { internationalization } from "@sps/shared-configuration";
import type { IComponentProps } from "./interface";

export function Component({ language, ...props }: IComponentProps) {
  const languages = internationalization.languages;
  return (
    <Editor
      {...props}
      languages={
        language && !languages.some((item) => item.code === language)
          ? [...languages, { code: language, title: language }]
          : languages
      }
    />
  );
}
