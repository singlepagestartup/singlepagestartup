import type { IComponentProps } from "./interface";
import ModulesPage from "../framework/Modules";
import { resolveFrameworkLink } from "../framework/navigation";
export function Component({ showFilters }: IComponentProps = {}) {
  return (
    <div
      data-module="host"
      data-model="page"
      data-variant="framework-module-find"
    >
      <ModulesPage
        showFilters={showFilters}
        resolveLink={resolveFrameworkLink}
      />
    </div>
  );
}
