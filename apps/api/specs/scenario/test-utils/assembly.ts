import { createAppAssembly } from "@sps/shared-backend-api";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";

/** Match the record access hooks installed by the API before opening a scenario. */
export function createScenarioAssembly() {
  const assembly = createAppAssembly();
  const subject = configureSubjectRecordAccess(assembly);
  // Scenarios dispatch the work themselves. Install publishers without starting a worker.
  subject.modules.social.message.configureDelivery({
    created: (messageId) => subject.messageDelivery.publish(messageId),
    linked: (messageId) => subject.messageDelivery.linked(messageId),
  });
  subject.modules.social.chatsToThreads.configureLinked((threadId) =>
    subject.messageDelivery.threadLinked(threadId),
  );
  return assembly;
}
