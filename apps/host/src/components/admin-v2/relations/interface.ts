import type { IReadOnlyTableQueryProps } from "@sps/shared-frontend-components/singlepage/admin-v2/table/read-only";
import type { ComponentType, ReactNode } from "react";
import type { IRelationScope } from "@sps/shared-frontend-components/singlepage/admin-v2/form/relations";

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

export type UseRelationRecords = (props: IReadOnlyTableQueryProps) => {
  status: "pending" | "error" | "success";
  data?: { id: string }[];
};

export interface IEndpointProps {
  id: string;
  language: string;
  providerIdentity?: boolean;
  readOnly?: boolean;
}

export interface IRelationEditorProps {
  scope: IRelationScope;
  data?: { id: string };
  initialValues?: Record<string, string>;
}

export interface IRelationControls {
  Editor: ComponentType<IRelationEditorProps>;
  canEdit: (row: { id: string }) => boolean;
  useDelete: () => { mutateAsync: (props: { id: string }) => Promise<unknown> };
}

export interface IRowEndpoint {
  label: string;
  render: () => ReactNode;
}
