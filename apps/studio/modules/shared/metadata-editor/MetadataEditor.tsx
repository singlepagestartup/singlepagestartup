"use client";

import { MetadataEditor as Editor } from "@sps/ui-adapter/metadata-editor";
import type { IComponentProps } from "./interface";

const studioLanguages = [
  { code: "ru", title: "Russian" },
  { code: "en", title: "English" },
];

export function MetadataEditor({ language, ...props }: IComponentProps) {
  const languages = studioLanguages;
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
