import {
  getPriceFormulaEditorParameters,
  getPriceFormulaParameter,
  getStorePriceFormulaParameter,
} from "@sps/ecommerce/relations/stores-to-products/sdk/model/src/lib/price-formula-parameters";
import { api as subjectApi } from "@sps/rbac/models/subject/sdk/client";
import type {
  ICatalogContext,
  IStoreProductDetail,
} from "@sps/rbac/models/subject/sdk/model";
import { Button, settingsFormStyles } from "@sps/shared-ui-shadcn";
import { FormulaEditor } from "@sps/shared-ui-shadcn/formula-editor";
import { useEffect, useState, type FormEvent } from "react";
import { hasStatus } from "../../../../../../subject-me-crm-module-store-workspace/view-model";

interface IProps {
  subjectId: string;
  storeId: string;
  productId: string;
  offerId?: string;
  priceFormula: NonNullable<IStoreProductDetail["priceFormula"]>;
  language: string;
  context?: ICatalogContext;
  onRefresh: () => Promise<IStoreProductDetail | undefined>;
  onDirtyChange: (dirty: boolean) => void;
}

interface IFormulaDraft {
  value: string;
  expected: string | null;
}

export function ProductPriceFormula({
  subjectId,
  storeId,
  productId,
  offerId,
  priceFormula: { expression, editable },
  language,
  context,
  onRefresh,
  onDirtyChange,
}: IProps) {
  const ru = language === "ru";
  const mutation =
    subjectApi.ecommerceModuleStoreFindByIdProductFindByIdUpdate();
  const [draft, setDraft] = useState<IFormulaDraft>();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const value = (editable ? draft?.value : undefined) ?? expression ?? "";
  const expected = draft ? draft.expected : expression;
  const dirty = editable && Boolean(draft);
  const blocked = conflict || expected !== expression;
  const pending = mutation.isPending || refreshing;
  const canSave = editable && Boolean(value.trim()) && !pending && !blocked;

  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  function change(value: string) {
    setDraft(value === (expression ?? "") ? undefined : { value, expected });
    setError("");
    setSaved(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    setError("");
    try {
      await mutation.mutateAsync({
        id: subjectId,
        ecommerceModuleStoreId: storeId,
        ecommerceModuleProductId: productId,
        data: { priceFormula: { offerId, expected, expression: value } },
      });
      setDraft(undefined);
      setSaved(true);
    } catch (failure) {
      if (hasStatus(failure, 409)) {
        setConflict(true);
        return;
      }
      setError(
        failure instanceof Error
          ? failure.message
          : ru
            ? "Не удалось сохранить формулу."
            : "Could not save the formula.",
      );
    }
  }

  async function reload() {
    setRefreshing(true);
    setError("");
    try {
      const latest = await onRefresh();
      if (latest) {
        setDraft(undefined);
        setConflict(false);
        return;
      }
      setError(
        ru
          ? "Не удалось загрузить сохранённую формулу."
          : "Could not reload the saved formula.",
      );
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid min-w-0 gap-3">
      <FormulaEditor
        label={ru ? "Формула расчёта цены" : "Price formula"}
        language={language}
        value={value}
        onValueChange={change}
        disabled={!editable || pending}
        required={editable}
        parameters={getPriceFormulaEditorParameters(
          language,
          context?.attributes,
          storeId,
          context?.currencies,
        )}
        resolveParameter={(name) =>
          getPriceFormulaParameter(name, language) ??
          getStorePriceFormulaParameter(name, language)
        }
      />
      {editable ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="submit"
            className={settingsFormStyles.primary}
            disabled={!canSave}
          >
            {mutation.isPending
              ? ru
                ? "Сохраняем…"
                : "Saving…"
              : ru
                ? "Сохранить формулу"
                : "Save formula"}
          </Button>
          {saved && (
            <p role="status" className="text-sm">
              {ru ? "Формула сохранена." : "Formula saved."}
            </p>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {ru ? "Формула доступна только для просмотра." : "Read-only formula."}
        </p>
      )}
      {editable && blocked && !mutation.isPending && (
        <div className="grid justify-items-start gap-2">
          <p role="alert" className="text-sm text-destructive">
            {ru
              ? "Сохранённая формула изменилась. Загрузите её заново, чтобы продолжить."
              : "The saved formula changed. Reload it to continue."}
          </p>
          <Button
            type="button"
            variant="outline"
            disabled={refreshing}
            onClick={reload}
          >
            {ru ? "Загрузить сохранённую формулу" : "Reload saved formula"}
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
