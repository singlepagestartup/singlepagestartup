import { IComponentPropsExtended } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export function Component(props: IComponentPropsExtended) {
  return (
    <ClientComponent
      subjectsToBillingModuleWallets={props.subjectsToBillingModuleWallets}
      subjectsToExecutions={props.subjectsToExecutions}
      subjectsToFileStorageModuleFiles={props.subjectsToFileStorageModuleFiles}
      subjectsToEcommerceModuleStores={props.subjectsToEcommerceModuleStores}
      subjectsToEcommerceModuleProducts={
        props.subjectsToEcommerceModuleProducts
      }
      subjectsToSocialModuleProfiles={props.subjectsToSocialModuleProfiles}
      subjectsToIdentities={props.subjectsToIdentities}
      subjectsToRoles={props.subjectsToRoles}
      subjectsToActions={props.subjectsToActions}
      subjectsToEcommerceModuleOrders={props.subjectsToEcommerceModuleOrders}
      subjectsToNotificationModuleTopics={
        props.subjectsToNotificationModuleTopics
      }
      subjectsToBillingModulePaymentIntents={
        props.subjectsToBillingModulePaymentIntents
      }
      subjectsToBlogModuleArticles={props.subjectsToBlogModuleArticles}
      variant={props.variant}
      id={props.id}
      data={props.data}
      className={props.className}
      language={props.language}
      isServer={props.isServer}
    />
  );
}
