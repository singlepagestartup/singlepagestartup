import { Component } from "../..";
import type { ISubjectWalletsProps } from "./interface";

export function SubjectWallets({ subjectId, language }: ISubjectWalletsProps) {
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
