import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";
export function Component({
  companies,
  workflows,
  language,
  screen,
  storeId,
  role,
  restrictedTotal,
}: IComponentProps) {
  return (
    <ClientComponent
      screen={screen}
      storeId={storeId}
      role={role}
      restrictedTotal={restrictedTotal}
      companies={companies}
      workflows={workflows}
      language={language}
    />
  );
}
