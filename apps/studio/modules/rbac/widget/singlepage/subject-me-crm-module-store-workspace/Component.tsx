import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";
export function Component({ companies, workflows, language }: IComponentProps) {
  return (
    <ClientComponent
      companies={companies}
      workflows={workflows}
      language={language}
    />
  );
}
