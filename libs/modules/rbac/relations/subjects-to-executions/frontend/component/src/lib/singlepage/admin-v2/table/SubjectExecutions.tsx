import { Component as SubjectsToExecutions } from "../../..";
import type { ISubjectExecutionsProps } from "./interface";

export function SubjectExecutions({
  subjectId,
  language,
  ...navigation
}: ISubjectExecutionsProps) {
  return (
    <SubjectsToExecutions
      key={subjectId}
      language={language}
      isServer={false}
      variant="admin-v2-table"
      show="execution"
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
