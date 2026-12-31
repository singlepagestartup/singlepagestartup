import type { IComponentProps } from "./interface";
import ModulesPage from "../framework/Modules";
import { resolveFrameworkLink } from "../framework/navigation";
export function Component({
  moduleSlug = "rbac",
  interactiveGuide,
}: IComponentProps = {}) {
  return (
    <div
      data-module="host"
      data-model="page"
      data-variant="framework-module-slug"
    >
      <ModulesPage
        interactiveGuide={interactiveGuide}
        navigationHref={`/framework/modules/${encodeURIComponent(moduleSlug)}`}
        resolveLink={resolveFrameworkLink}
      />
    </div>
  );
}
