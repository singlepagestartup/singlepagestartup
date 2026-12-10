"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { api } from "@sps/rbac/models/subject/sdk/client";
import type {
  IOrderArtifact,
  IOrderWorkView,
} from "@sps/rbac/models/subject/sdk/model";
import { Button } from "@sps/shared-ui-shadcn";
import { FilePreview } from "@sps/ui-adapter";

interface IProps {
  subjectId: string;
  work: IOrderWorkView;
  language: string;
  storeTest?: boolean;
  checkoutHref?: string;
  onReadArtifact?: (id: string) => Promise<Blob>;
}

export async function downloadOrderArtifact(
  subjectId: string,
  orderId: string,
  artifactId: string,
  filename: string,
) {
  const blob = await api.orderWork.content({
    id: subjectId,
    orderId,
    artifactId,
  });
  saveOrderArtifact(blob, filename);
}

function saveOrderArtifact(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const extension =
    {
      "application/pdf": ".pdf",
      "image/png": ".png",
      "image/jpeg": ".jpg",
      "image/webp": ".webp",
    }[blob.type] ?? "";
  a.download = /\.[^./]+$/u.test(filename) ? filename : filename + extension;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function OrderResult({
  subjectId,
  work,
  language,
  storeTest,
  checkoutHref,
  onReadArtifact,
}: IProps) {
  const ru = language === "ru";
  const [error, setError] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const draft = work.files.at(-1);
  const preview =
    !draft?.invalidatedByCartEdit && !work.result ? draft?.preview : undefined;
  const readDraft = useCallback(
    (signal?: AbortSignal, maxBytes?: number) => {
      if (!preview) return Promise.reject(new Error("Draft unavailable"));
      return onReadArtifact
        ? onReadArtifact(preview.id)
        : api.orderWork.content({
            id: subjectId,
            orderId: work.orderId,
            artifactId: preview.id,
            options: { signal },
            maxBytes,
          });
    },
    [onReadArtifact, preview, subjectId, work.orderId],
  );
  const canCheckout =
    !onReadArtifact &&
    !storeTest &&
    checkoutHref &&
    !draft?.invalidatedByCartEdit &&
    work.state === "awaiting-payment";
  const status = {
    "awaiting-payment": ru ? "Ожидает оплаты" : "Awaiting payment",
    paid: ru ? "Оплачен" : "Paid",
    preparing: ru ? "Собирается" : "Being packed",
    "in-transit": ru ? "В пути" : "In transit",
    delivered: ru ? "Вручён" : "Delivered",
    canceled: ru ? "Отменён" : "Cancelled",
    "in-progress": undefined,
    completed: undefined,
    "awaiting-result": undefined,
  }[work.state];

  async function download(artifact: IOrderArtifact, filename: string) {
    setError("");
    setDownloadingId(artifact.id);
    try {
      if (onReadArtifact) {
        const blob = await onReadArtifact(artifact.id);
        saveOrderArtifact(blob, filename);
      } else {
        await downloadOrderArtifact(
          subjectId,
          work.orderId,
          artifact.id,
          filename,
        );
      }
    } catch {
      setError(ru ? "Не удалось открыть файл." : "Could not open the file.");
    } finally {
      setDownloadingId(null);
    }
  }

  if (
    !preview &&
    !work.result &&
    !work.receipt &&
    !status &&
    !work.trackingNumber &&
    !work.expertArchive?.length
  )
    return null;
  return (
    <section
      className="grid gap-3 rounded-xl border border-border bg-card p-4"
      aria-label={ru ? "Результат работы" : "Order result"}
    >
      {preview && (
        <FilePreview
          language={language}
          layout="row"
          name={draft?.name || (ru ? "Черновик" : "Draft")}
          mimeType={draft?.previewMimeType}
          onDownload={readDraft}
        />
      )}
      {canCheckout && (
        <Button
          asChild
          variant="primary"
          className="min-h-11 justify-self-start"
        >
          <Link href={checkoutHref}>
            {ru ? "Перейти к оплате" : "Continue to payment"}
          </Link>
        </Button>
      )}
      {status && (
        <p role="status" className="text-sm font-medium">
          {status}
        </p>
      )}
      {work.trackingNumber && (
        <p className="text-sm">
          {ru ? "Номер отслеживания" : "Tracking number"} ·{" "}
          {work.trackingNumber}
        </p>
      )}
      {work.expertArchive && work.expertArchive.length > 0 && (
        <section
          aria-label={
            ru
              ? "Характеристики на момент покупки"
              : "Specifications at purchase"
          }
          className="grid gap-2"
        >
          <h3 className="text-sm font-semibold">
            {ru
              ? "Характеристики на момент покупки"
              : "Specifications at purchase"}
          </h3>
          {work.expertArchive.map(
            ({ sourceId, versionDigest, title, content }) => (
              <details
                key={sourceId}
                className="rounded-lg border border-border px-3"
              >
                <summary className="flex min-h-11 cursor-pointer items-center break-words text-sm font-medium">
                  {title}
                </summary>
                <p className="whitespace-pre-wrap break-words pb-3 text-sm">
                  {content}
                </p>
                <dl className="grid gap-1 border-t border-border py-2 text-xs text-muted-foreground">
                  <dt>{ru ? "ID источника" : "Source ID"}</dt>
                  <dd className="break-all font-mono">{sourceId}</dd>
                  <dt>{ru ? "Хеш версии" : "Version hash"}</dt>
                  <dd className="break-all font-mono">{versionDigest}</dd>
                </dl>
              </details>
            ),
          )}
        </section>
      )}
      {work.result && (
        <Button
          type="button"
          variant="outline"
          className="min-h-11 justify-self-start"
          disabled={downloadingId !== null}
          onClick={() =>
            void download(
              work.result!,
              work.result!.name || `order-${work.orderId}`,
            )
          }
        >
          {ru ? "Скачать оригинал" : "Download original"}
        </Button>
      )}
      {work.receipt && (
        <Button
          type="button"
          variant="outline"
          className="min-h-11 justify-self-start"
          disabled={downloadingId !== null}
          onClick={() =>
            void download(work.receipt!, `receipt-${work.orderId}`)
          }
        >
          {ru ? "Скачать чек" : "Download receipt"}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
