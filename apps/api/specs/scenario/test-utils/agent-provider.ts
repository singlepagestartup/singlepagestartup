import { estimateWorkWithFiles } from "@sps/shared-third-parties";
import type { Service as Execution } from "@sps/rbac/models/execution/backend/app/api/src/lib/service";
import type { SubjectServiceDependencies } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/singlepage";
import type { IProviderModelBinding } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";

export function connectAgentProvider(
  subject: SubjectServiceDependencies<"providerConnections">,
  ownerId: string,
  storeId: string,
  subjectId: string,
  secret: string,
  models?: IProviderModelBinding[],
) {
  return subject.providerConnections.change(ownerId, {
    operation: "connect",
    storeId,
    subjectId,
    provider: "openai",
    label: "Scenario employee",
    externalAccount: subjectId,
    secret,
    models,
  });
}

/** Rollback fixtures have no commit boundary. Only their offline provider may count inputs. */
export function useOfflineInputCount(worker: Execution) {
  jest
    .spyOn(worker, "countProviderInput")
    .mockImplementation((request, secret) => {
      if (!jest.isMockFunction(globalThis.fetch)) {
        throw new Error(
          "An offline token counter requires a simulated provider",
        );
      }
      return estimateWorkWithFiles(request, secret, globalThis.fetch);
    });
}
