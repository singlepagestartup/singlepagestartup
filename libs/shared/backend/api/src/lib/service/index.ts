export { Service as CRUDService } from "./crud";
export { type IService, type IDeleteRecord } from "./interface";
export { currentCascadeRoot, currentCascadeMemberId } from "./cascade";
export { RelationTarget } from "./relation-target";
export type {
  IContentChildRef,
  IContentCollectionQuery,
  IContentFields,
  IContentModel,
  IContentModelVariant,
  IContentModule,
  IContentReadContext,
  IContentRecord,
  IContentRelation,
  IContentRelationVariant,
  IContentSdk,
} from "@sps/shared-frontend-api";
