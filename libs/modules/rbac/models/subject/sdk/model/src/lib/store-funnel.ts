import type { z } from "zod";
import {
  funnelEditCommands,
  saveFunnelSchema,
} from "@sps/ecommerce/relations/stores-to-crm-module-funnels/sdk/model";
import type { ICrmWorkspaceFunnel } from "./crm-workspace";

export const storeCreateFunnelSchema = saveFunnelSchema
  .omit({ bindings: true })
  .strict()
  .omit({ funnelId: true });

export interface IStoreCreateFunnelInput extends z.input<
  typeof storeCreateFunnelSchema
> {}

export interface IStoreCreateFunnelResult {
  kind: "save";
  data: ICrmWorkspaceFunnel;
}

export const storeSaveFunnelSettingsSchema = funnelEditCommands[0].shape.funnel;

export interface IStoreSaveFunnelSettingsInput extends z.input<
  typeof storeSaveFunnelSettingsSchema
> {}

export interface IStoreSaveFunnelSettingsResult {
  kind: "save-funnel-settings";
  data: ICrmWorkspaceFunnel;
}

export const storeCreateFunnelStageSchema = funnelEditCommands[1].shape.funnel;

export interface IStoreCreateFunnelStageInput extends z.input<
  typeof storeCreateFunnelStageSchema
> {}

export interface IStoreCreateFunnelStageResult {
  kind: "save-funnel-stage";
  data: ICrmWorkspaceFunnel;
}

export const storeUpdateFunnelStageSchema = funnelEditCommands[1].shape.funnel;

export interface IStoreUpdateFunnelStageInput extends z.input<
  typeof storeUpdateFunnelStageSchema
> {}

export interface IStoreUpdateFunnelStageResult {
  kind: "save-funnel-stage";
  data: ICrmWorkspaceFunnel;
}

export const storeMoveFunnelStageSchema = funnelEditCommands[2].shape.funnel;

export interface IStoreMoveFunnelStageInput extends z.input<
  typeof storeMoveFunnelStageSchema
> {}

export interface IStoreMoveFunnelStageResult {
  kind: "move-funnel-stage";
  data: ICrmWorkspaceFunnel;
}

export const storeDeleteFunnelStageSchema = funnelEditCommands[3].shape.funnel;

export interface IStoreDeleteFunnelStageInput extends z.input<
  typeof storeDeleteFunnelStageSchema
> {}

export interface IStoreDeleteFunnelStageResult {
  kind: "delete-funnel-stage";
  data: ICrmWorkspaceFunnel;
}
