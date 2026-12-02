import { Component } from "../..";
import type { ISubjectFilesProps } from "./interface";

export function SubjectFiles({ subjectId, language }: ISubjectFilesProps) {
  return (
    <Component
      key={subjectId}
      language={language}
      isServer={false}
      variant="find"
      apiProps={{
        params: {
          filters: {
            and: [{ column: "subjectId", method: "eq", value: subjectId }],
          },
        },
      }}
    />
  );
}
