import { Component } from "../../..";
import type { ISubjectFilesProps } from "./interface";

export function SubjectFiles({
  subjectId,
  language,
  ...navigation
}: ISubjectFilesProps) {
  return (
    <Component
      key={subjectId}
      language={language}
      isServer={false}
      variant="admin-v2-table"
      {...navigation}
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
