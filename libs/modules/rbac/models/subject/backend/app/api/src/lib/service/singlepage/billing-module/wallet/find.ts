import { withConsistencySnapshot } from "@sps/shared-backend-api";
import { AccountOperation } from "../../billing/accounts/operation";

export class Service extends AccountOperation {
  execute(actorId: string) {
    return withConsistencySnapshot(() => this.overview.read(actorId));
  }
}
