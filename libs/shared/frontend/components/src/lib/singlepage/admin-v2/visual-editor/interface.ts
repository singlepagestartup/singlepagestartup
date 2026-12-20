import type { ReactNode } from "react";
import type {
  IEditorRecord,
  IEditorTarget,
} from "@sps/shared-frontend-client-utils";

export interface IEditorActions {
  record: IEditorTarget;
  language: string;
  onClose: () => void;
  onSaved: () => void;
  onDeleted: () => void;
}

export interface IVisualEditorProps {
  language: string;
  root: HTMLElement;
  onExit: () => void;
  onRefresh: (deleted?: IEditorRecord) => void;
  supports: (record: IEditorRecord) => boolean;
  renderForm: (props: IEditorActions) => ReactNode;
}

export interface IEditorPolicy {
  model?: Readonly<Record<string, false | { ru: string; en: string }>>;
  relation?: Readonly<Record<string, false | { ru: string; en: string }>>;
}
