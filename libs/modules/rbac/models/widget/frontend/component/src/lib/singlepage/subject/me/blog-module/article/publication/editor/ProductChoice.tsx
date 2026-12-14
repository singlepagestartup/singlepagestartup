"use client";

import type { api } from "@sps/rbac/models/subject/sdk/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  settingsFormStyles,
} from "@sps/shared-ui-shadcn";
import { useCallback, useState } from "react";
import { localizedTitle, publicationText } from "../dictionary";
import { ProductForm } from "../products/ProductForm";

interface IProductChoiceProps {
  language: string;
  subjectId: string;
  socialModuleProfileId: string;
  value: string;
  query: ReturnType<typeof api.publicationProducts>;
  locked: boolean;
  onChange: (value: string) => void;
}

export function ProductChoice({
  language,
  subjectId,
  socialModuleProfileId,
  value,
  query,
  locked,
  onChange,
}: IProductChoiceProps) {
  const text = publicationText(language);
  const denied =
    query.error &&
    typeof query.error === "object" &&
    "status" in query.error &&
    [401, 403, 404].includes(Number(query.error.status));
  const context = denied ? undefined : query.data;
  const [dialog, setDialog] = useState(false);
  const selectCreated = useCallback(
    ({ productId }: { productId: string }) => {
      onChange(productId);
      setDialog(false);
    },
    [onChange],
  );

  return (
    <div className="grid gap-3">
      {query.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          {text.productLoading}
        </p>
      )}
      {query.isError && (
        <div role="alert" className="grid justify-items-start gap-2 text-sm">
          {text.productLoadError}
          <button
            type="button"
            className={settingsFormStyles.secondary}
            onClick={() => void query.refetch()}
          >
            {text.retry}
          </button>
        </div>
      )}
      {context && (
        <>
          <label className={settingsFormStyles.label}>
            {text.linkedProduct}
            <select
              className={settingsFormStyles.field}
              value={value}
              onChange={(event) => onChange(event.currentTarget.value)}
              required
            >
              <option value="">{text.chooseProduct}</option>
              {value &&
                !context.products.some(
                  ({ productId }) => productId === value,
                ) && (
                  <option value={value} disabled>
                    {text.productInUse}
                  </option>
                )}
              {context.products.map((product) => (
                <option key={product.productId} value={product.productId}>
                  {localizedTitle(product.title, language) || product.slug} ·{" "}
                  {product.type === "subscription"
                    ? text.subscription
                    : text.oneOff}
                </option>
              ))}
            </select>
          </label>
          {!context.products.length && (
            <p className="text-sm text-muted-foreground">{text.noProducts}</p>
          )}
          <Dialog open={dialog} onOpenChange={setDialog}>
            <DialogTrigger asChild>
              <button
                type="button"
                disabled={locked}
                className={settingsFormStyles.secondary + " justify-self-start"}
              >
                {text.createProduct}
              </button>
            </DialogTrigger>
            <DialogContent
              className="max-h-[90dvh] w-[calc(100%-1rem)] overflow-y-auto rounded-xl"
              closeLabel={text.close}
            >
              <DialogTitle
                className={
                  context.stores.length && context.currencies.length
                    ? "sr-only"
                    : undefined
                }
              >
                {text.createProduct}
              </DialogTitle>
              <DialogDescription className="sr-only">
                {text.reuseProduct}
              </DialogDescription>
              <ProductForm
                language={language}
                subjectId={subjectId}
                socialModuleProfileId={socialModuleProfileId}
                context={context}
                refresh={() => void query.refetch()}
                refreshing={query.isFetching}
                onCreated={selectCreated}
              />
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}
