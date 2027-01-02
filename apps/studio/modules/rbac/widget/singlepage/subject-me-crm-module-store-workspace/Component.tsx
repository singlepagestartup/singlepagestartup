import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";
export function Component({
  companies,
  workflows,
  language,
  screen,
  storeId,
}: IComponentProps) {
  return (
    <ClientComponent
      screen={screen}
      storeId={storeId}
      companies={companies}
      workflows={workflows}
      language={language}
    />
  );
}
