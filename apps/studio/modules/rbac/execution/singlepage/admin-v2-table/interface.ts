export type JsonValue =
  null | string | number | boolean | JsonValue[] | { [key: string]: JsonValue };

export interface IRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  sourceVersions: JsonValue[];
  stepKey: string;
  requestDigest: string | null;
  decisionInput: JsonValue | null;
  publicationId: string | null;
  assignmentRevision: number | null;
  capability: string;
  currencyId: string;
  providerConnectionId: string | null;
  providerIdentityId: string | null;
  credentialVersion: string | null;
  providerMode: string;
  provider: string;
  externalAccount: string;
  model: string;
  terms: JsonValue;
  maximum: string;
  budget: JsonValue | null;
  state: string;
  result: JsonValue | null;
  providerRequestId: string | null;
  deletedAt: string | null;
}

export const variant = "admin-v2-table";
export interface IComponentProps {
  variant?: typeof variant;
  empty?: boolean;
}
export interface IComponentPropsExtended extends IComponentProps {}
