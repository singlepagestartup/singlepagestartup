import type { IStoreEmployee, IStoreParticipant } from "./store-employee";

export interface IStoreTaskOffer {
  id: string;
  productId: string;
  title: string;
  kind: "service" | "physical";
  workPaymentMode?: "metered" | "fixed-result";
}

export interface IStoreTaskProduct {
  id: string;
  title?: string;
  localizedTitle?: Record<string, string | undefined>;
}

export interface IStoreTaskOptions {
  participants: IStoreParticipant[];
  canManageEmployees: boolean;
  employees: IStoreEmployee[];
  stageModelsByAssignee?: Record<
    string,
    { text: string[]; image: string[]; decision: string[] }
  >;
  offers?: IStoreTaskOffer[];
  products?: IStoreTaskProduct[];
}
