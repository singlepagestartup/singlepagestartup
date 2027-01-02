import type { Context } from "hono";
import type { Service } from "../../../../../service";
import { Handler as ParentHandler } from "./index";
export class Handler extends ParentHandler<
  Service["authorPublications"]["findWidgets"]
> {
  execute(c: Context) {
    return this.respond(c, async () => {
      return this.operation(this.articleScope(c));
    });
  }
}
