import { withConsistencySnapshot } from "@sps/shared-backend-api";
import type { Context } from "hono";
import { z } from "zod";
import type { Service } from "../../../../../service";

import { Handler as ParentHandler, id } from "./index";
const workspaceQuery = z
  .strictObject({ profileId: id.optional(), articleId: id.optional() })
  .refine(({ profileId, articleId }) => !articleId || Boolean(profileId));
export class Handler extends ParentHandler<
  Service["authorPublications"]["workspace"]
> {
  execute(c: Context) {
    return this.respond(c, () =>
      withConsistencySnapshot(() =>
        this.operation({
          subjectId: id.parse(c.get("signedInSubjectId")),
          ...workspaceQuery.parse(c.req.query()),
        }),
      ),
    );
  }
}
