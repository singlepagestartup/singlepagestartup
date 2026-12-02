import { Component as SubjectsToExecutions } from "../..";
import type { ISubjectExecutionsProps } from "./interface";

export function SubjectExecutions({
  subjectId,
  language,
}: ISubjectExecutionsProps) {
  return (
    <SubjectsToExecutions
      key={subjectId}
      language={language}
      isServer={false}
      variant="find"
      show="execution"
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
