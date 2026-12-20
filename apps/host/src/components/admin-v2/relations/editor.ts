import {
  modelRemoval,
  relationRemoval,
} from "@sps/shared-frontend-components/singlepage/admin-v2/visual-editor/messages";
import { adminModules } from "./bindings";
import { editorPolicies } from "./editorPolicies";
import type { IAdminModule, IRelationEntity } from "./interface";

const modules: Readonly<Record<string, IAdminModule | undefined>> =
  adminModules;

/** Only the effective Admin V2 bindings can provide forms. Detail views are read-only. */
export function editorForm({ module, kind, name }: IRelationEntity) {
  if (!Object.hasOwn(modules, module)) return;
  const owner = modules[module];
  if (!owner) return;
  const messages = editorPolicies[module]?.[kind];
  const message =
    messages && Object.hasOwn(messages, name) ? messages[name] : undefined;
  if (message === false) return;

  if (kind === "model") {
    if (!Object.hasOwn(owner.modelForms, name)) return;
    const Model = owner.modelForms[name];
    if (!Model || Model.readOnly) return;
    return { kind, Model, consequence: message ?? modelRemoval };
  }
  if (!Object.hasOwn(owner.relationBindings, name)) return;
  const binding = owner.relationBindings[name];
  if (binding?.editable === false || !binding?.renderForm) return;
  return {
    kind,
    renderForm: binding.renderForm,
    canEdit: binding.canEdit,
    consequence: message ?? relationRemoval,
  };
}
