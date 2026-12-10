export interface IRelationEntity {
  module: string;
  name: string;
  kind: "model" | "relation";
}

export interface IRelationField extends IRelationEntity {
  column: string;
  label: string;
  many?: boolean;
  discriminator?: { column: string; value: string };
}

export interface IRelationSource extends IRelationEntity {
  left?: string;
  right?: string;
  roleColumn?: "role" | "variant";
  fields: readonly IRelationField[];
  title: string;
}

export interface IRelationView {
  id: string;
  peerKey: string;
  peerModule: string;
  title: string;
  source: IRelationSource;
  fields: readonly IRelationField[];
  outgoing: boolean;
}
