import { Component } from "../../..";
import type { ISubjectWalletsProps } from "./interface";

export function SubjectWallets({
  subjectId,
  language,
  ...navigation
}: ISubjectWalletsProps) {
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
