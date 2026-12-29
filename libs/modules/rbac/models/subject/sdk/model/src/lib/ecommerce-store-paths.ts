import { route } from "./route";
import type {
  IStoreCreateEmployeeInput,
  IStoreSetEmployeeWorkWalletInput,
  IStoreOpenEmployeeChatInput,
  IStoreCreateEmployeeThreadInput,
} from "./store-employee";
import type {
  IStoreOpenOrderWorkInput,
  IStoreAskOfferInput,
  IStoreAddOfferInput,
  IStoreFulfillInput,
} from "./store-order";
import type {
  IStoreCreateFunnelInput,
  IStoreSaveFunnelSettingsInput,
  IStoreCreateFunnelStageInput,
  IStoreUpdateFunnelStageInput,
  IStoreMoveFunnelStageInput,
  IStoreDeleteFunnelStageInput,
} from "./store-funnel";
import type {
  IStoreJoinTaskChatInput,
  IStoreTransitionInput,
  IStoreAssignInput,
} from "./store-task";

export interface IStoreScope {
  id: string;
  ecommerceModuleStoreId: string;
}

export interface IStoreOrderScope extends IStoreScope {
  ecommerceModuleOrderId: string;
}

export interface IStoreCustomerScope extends IStoreScope {
  customerId: string;
}

export interface IStoreEmployeeScope extends IStoreScope {
  employeeSubjectId: string;
}

export interface IStoreTaskScope extends IStoreScope {
  crmModuleTaskId: string;
}

export interface IStoreTaskThreadScope extends IStoreTaskScope {
  socialModuleChatId: string;
  socialModuleThreadId: string;
}

export interface IStoreTaskThreadMessageScope extends IStoreTaskThreadScope {
  socialModuleMessageId: string;
}

export function ecommerceModuleStoreListPath(props: { id: string }) {
  return `${route}/${encodeURIComponent(props.id)}/ecommerce-module/stores`;
}

export function ecommerceModuleStorePath(props: IStoreScope) {
  return `${ecommerceModuleStoreListPath(props)}/${encodeURIComponent(props.ecommerceModuleStoreId)}`;
}

export function storeOptionsPath(props: IStoreScope) {
  return `${ecommerceModuleStorePath(props)}/crm-module/task-options`;
}

export function storeProductCountPath(props: IStoreScope) {
  return `${ecommerceModuleStorePath(props)}/product-count`;
}

export function storeOrderCountPath(props: IStoreScope) {
  return `${ecommerceModuleStorePath(props)}/order-count`;
}

export function storeCrmModuleTaskCountPath(props: IStoreScope) {
  return `${ecommerceModuleStorePath(props)}/crm-module/task-count`;
}

export function storeOrdersPath(props: IStoreScope) {
  return `${ecommerceModuleStorePath(props)}/orders`;
}

export function storeOrderPath(props: IStoreOrderScope) {
  return `${ecommerceModuleStorePath(props)}/orders/${encodeURIComponent(props.ecommerceModuleOrderId)}`;
}

export function storeCustomersPath(props: IStoreScope) {
  return `${ecommerceModuleStorePath(props)}/customers`;
}

export function storeCustomerPath(props: IStoreCustomerScope) {
  return `${ecommerceModuleStorePath(props)}/customers/${encodeURIComponent(props.customerId)}`;
}

export function storeEmployeesPath(props: IStoreScope) {
  return `${ecommerceModuleStorePath(props)}/employees`;
}

export function storeEmployeePath(props: IStoreEmployeeScope) {
  return `${ecommerceModuleStorePath(props)}/employees/${encodeURIComponent(props.employeeSubjectId)}`;
}

export function storeFunnelsPath(props: IStoreScope) {
  return `${ecommerceModuleStorePath(props)}/crm-module/funnels`;
}

export function storeFunnelPath(props: IStoreScope) {
  return `${ecommerceModuleStorePath(props)}/crm-module/funnels/by-slug`;
}

export function storeTasksPath(props: IStoreScope) {
  return `${ecommerceModuleStorePath(props)}/crm-module/tasks`;
}

export function storeDetailPath(props: IStoreTaskScope) {
  return `${ecommerceModuleStorePath(props)}/crm-module/tasks/${encodeURIComponent(props.crmModuleTaskId)}`;
}

export function storeIntakePath(props: IStoreScope) {
  return `${ecommerceModuleStorePath(props)}/crm-module/task-offers`;
}

export function storeThreadPath(props: IStoreTaskThreadScope) {
  return `${ecommerceModuleStorePath(props)}/crm-module/tasks/${encodeURIComponent(props.crmModuleTaskId)}/social-module/chats/${encodeURIComponent(props.socialModuleChatId)}/threads/${encodeURIComponent(props.socialModuleThreadId)}`;
}

export function storeSendPath(props: IStoreTaskThreadScope) {
  return `${storeThreadPath(props)}/messages`;
}

export function storeAttachmentPath(
  props: IStoreTaskThreadMessageScope & { attachmentId: string },
) {
  return `${storeThreadPath(props)}/messages/${encodeURIComponent(props.socialModuleMessageId)}/attachments/${encodeURIComponent(props.attachmentId)}`;
}

export function storeArtifactPath(
  props: IStoreTaskThreadScope & { artifactId: string },
) {
  return `${storeThreadPath(props)}/artifacts/${encodeURIComponent(props.artifactId)}`;
}

export function storeCreateEmployeePath(
  id: string,
  data: IStoreCreateEmployeeInput,
) {
  return `${ecommerceModuleStorePath({ id, ecommerceModuleStoreId: data.storeId })}/employees`;
}

export function storeSetEmployeeWorkWalletPath(
  id: string,
  data: IStoreSetEmployeeWorkWalletInput,
) {
  return `${ecommerceModuleStorePath({ id, ecommerceModuleStoreId: data.storeId })}/employees/${encodeURIComponent(data.subjectId)}/work-wallet`;
}

export function storeOpenEmployeeChatPath(
  id: string,
  data: IStoreOpenEmployeeChatInput,
) {
  return `${ecommerceModuleStorePath({ id, ecommerceModuleStoreId: data.storeId })}/employees/${encodeURIComponent(data.subjectId)}/social-module/chat`;
}

export function storeCreateEmployeeThreadPath(
  id: string,
  data: IStoreCreateEmployeeThreadInput,
) {
  return `${ecommerceModuleStorePath({ id, ecommerceModuleStoreId: data.storeId })}/employees/${encodeURIComponent(data.subjectId)}/social-module/threads`;
}

export function storeJoinTaskChatPath(
  id: string,
  data: IStoreJoinTaskChatInput,
) {
  return `${ecommerceModuleStorePath({ id, ecommerceModuleStoreId: data.storeId })}/crm-module/tasks/${encodeURIComponent(data.taskId)}/social-module/chat`;
}

export function storeOpenOrderWorkPath(
  id: string,
  data: IStoreOpenOrderWorkInput,
) {
  return `${ecommerceModuleStorePath({ id, ecommerceModuleStoreId: data.storeId })}/orders/${encodeURIComponent(data.orderId)}/work`;
}

export function storeAskOfferPath(id: string, data: IStoreAskOfferInput) {
  return `${ecommerceModuleStorePath({ id, ecommerceModuleStoreId: data.storeId })}/offers/${encodeURIComponent(data.offerId)}/questions`;
}

export function storeAddOfferPath(id: string, data: IStoreAddOfferInput) {
  return `${ecommerceModuleStorePath({ id, ecommerceModuleStoreId: data.storeId })}/offers/${encodeURIComponent(data.offerId)}/cart`;
}

export function storeFulfillPath(id: string, data: IStoreFulfillInput) {
  return `${ecommerceModuleStorePath({ id, ecommerceModuleStoreId: data.storeId })}/orders/${encodeURIComponent(data.orderId)}/crm-module/tasks/${encodeURIComponent(data.taskId)}/fulfillment`;
}

export function storeCreateFunnelPath(
  id: string,
  data: IStoreCreateFunnelInput,
) {
  return `${ecommerceModuleStorePath({ id, ecommerceModuleStoreId: data.storeId })}/crm-module/funnels`;
}

export function storeSaveFunnelSettingsPath(
  id: string,
  data: IStoreSaveFunnelSettingsInput,
) {
  return `${ecommerceModuleStorePath({ id, ecommerceModuleStoreId: data.storeId })}/crm-module/funnels/${encodeURIComponent(data.funnelId)}/settings`;
}

export function storeCreateFunnelStagePath(
  id: string,
  data: IStoreCreateFunnelStageInput,
) {
  return `${ecommerceModuleStorePath({ id, ecommerceModuleStoreId: data.storeId })}/crm-module/funnels/${encodeURIComponent(data.funnelId)}/stages`;
}

export function storeUpdateFunnelStagePath(
  id: string,
  data: IStoreUpdateFunnelStageInput,
) {
  return `${ecommerceModuleStorePath({ id, ecommerceModuleStoreId: data.storeId })}/crm-module/funnels/${encodeURIComponent(data.funnelId)}/stages/${encodeURIComponent(data.stage.id)}`;
}

export function storeMoveFunnelStagePath(
  id: string,
  data: IStoreMoveFunnelStageInput,
) {
  return `${ecommerceModuleStorePath({ id, ecommerceModuleStoreId: data.storeId })}/crm-module/funnels/${encodeURIComponent(data.funnelId)}/stages/${encodeURIComponent(data.stageId)}/position`;
}

export function storeDeleteFunnelStagePath(
  id: string,
  data: IStoreDeleteFunnelStageInput,
) {
  return `${ecommerceModuleStorePath({ id, ecommerceModuleStoreId: data.storeId })}/crm-module/funnels/${encodeURIComponent(data.funnelId)}/stages/${encodeURIComponent(data.stageId)}`;
}

export function storeTransitionPath(id: string, data: IStoreTransitionInput) {
  return `${ecommerceModuleStorePath({ id, ecommerceModuleStoreId: data.storeId })}/crm-module/tasks/${encodeURIComponent(data.taskId)}/transitions`;
}

export function storeAssignPath(id: string, data: IStoreAssignInput) {
  return `${ecommerceModuleStorePath({ id, ecommerceModuleStoreId: data.storeId })}/crm-module/tasks/${encodeURIComponent(data.taskId)}/assignee`;
}

export interface IStoreProductScope extends IStoreScope {
  ecommerceModuleProductId: string;
}

export interface IStoreDirectoryScope extends IStoreScope {
  kind: import("./store-catalog-directories").TStoreCatalogDirectoryKind;
}

export function storeProductsPath(props: IStoreScope) {
  return ecommerceModuleStorePath(props) + "/products";
}
export function storeProductPath(props: IStoreProductScope) {
  return (
    storeProductsPath(props) +
    "/" +
    encodeURIComponent(props.ecommerceModuleProductId)
  );
}
export function storeCurrenciesPath(props: IStoreScope) {
  return ecommerceModuleStorePath(props) + "/currencies";
}
export function storeDirectoryPath(props: IStoreDirectoryScope) {
  return (
    ecommerceModuleStorePath(props) +
    "/directories/" +
    encodeURIComponent(props.kind)
  );
}
export function storeDirectoryRecordPath(
  props: IStoreDirectoryScope & { recordId: string },
) {
  return storeDirectoryPath(props) + "/" + encodeURIComponent(props.recordId);
}
