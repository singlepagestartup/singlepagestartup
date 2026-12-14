import { IRouteRule } from "@sps/shared-utils";
import {
  privateArticleFileSettingsRoute,
  privateArticleWidgetSettingsRoute,
  protectedWidgetAdminRoute,
  publicationRoutes,
} from "@sps/rbac/models/permission/backend/app/api/src/lib/service/singlepage/sensitive-routes";

/**
 * Framework-default routes the observer pipeline SKIPS (singlepage layer).
 *
 * A request matching any rule does not trigger observer broadcast pipelines —
 * broadcast endpoints are excluded to avoid recursive observation. Projects
 * extend in `./startup.ts` or via constructor options.
 */
export const skippedRoutes: IRouteRule[] = [
  // Mutation responses may contain unpublished text, file names and grants.
  privateArticleFileSettingsRoute,
  privateArticleWidgetSettingsRoute,
  protectedWidgetAdminRoute,
  ...publicationRoutes,
  {
    regexPath: /\/api\/broadcast/,
  },
];
