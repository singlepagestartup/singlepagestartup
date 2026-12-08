import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { jsPDF } from "jspdf";
import sharp from "sharp";
import type { IFunnelStage } from "@sps/crm/models/stage/sdk/model";

function systemAction(
  stage: IFunnelStage | undefined,
  evidence: "result-accepted" | "external-event" | "file-access",
) {
  const actions = stage?.actions.filter(
    (action) =>
      action.actors.includes("system") && action.evidence.includes(evidence),
  );
  return actions?.length === 1 ? actions[0] : undefined;
}

export function fixedFileCheckoutStages(
  stages: IFunnelStage[],
  reviewStageId: string,
) {
  const activeStage = (id: string | undefined) =>
    stages.find((stage) => stage.id === id && !stage.archived);
  const acceptance = systemAction(
    activeStage(reviewStageId),
    "result-accepted",
  );
  const paymentStage = activeStage(acceptance?.nextStageId);
  if (
    acceptance?.outcome ||
    paymentStage?.behavior !== "external-event" ||
    (paymentStage.waiting &&
      paymentStage.waiting.expectedEvent !== "external-event")
  ) {
    return;
  }
  const payment = systemAction(paymentStage, "external-event");
  const deliveryStage = activeStage(payment?.nextStageId);
  const delivery = systemAction(deliveryStage, "file-access");
  if (
    payment?.outcome ||
    !deliveryStage?.defaultAssigneeSubjectId ||
    deliveryStage.behavior ||
    (deliveryStage.output ?? "chat") !== "chat" ||
    deliveryStage.waiting ||
    delivery?.outcome !== "completed" ||
    delivery.nextStageId ||
    delivery.deliveryStage ||
    deliveryStage.actions.some(
      (action) =>
        action.actors.includes("system") &&
        (action.evidence.includes("external-event") ||
          action.evidence.includes("delivery")),
    )
  ) {
    return;
  }
  return { paymentStage, deliveryStage };
}

export function isFixedFilePaymentStage(
  task: { status: string; stageId: string; expectedEvent?: string | null },
  stage: IFunnelStage,
) {
  return (
    task.stageId === stage.id &&
    (task.status === "active" ||
      (task.status === "waiting" && task.expectedEvent === "external-event"))
  );
}

function makePdf(
  executionId: string,
  text: string,
  font: string,
  preview: boolean,
) {
  const document = new jsPDF({ compress: true });
  const token = createHash("sha256")
    .update(`${executionId}:${preview}`)
    .digest("hex")
    .slice(0, 32);
  document.setFileId(token);
  document.setCreationDate(new Date(0));
  document.addFileToVFS("Manrope.ttf", font);
  document.addFont("Manrope.ttf", "Manrope", "normal");
  document.setFont("Manrope");
  document.setFontSize(11);
  const lines = document.splitTextToSize(text, 175) as string[];
  let y = 20;
  if (preview) {
    document.text("Предпросмотр", 15, y);
    y += 10;
  }
  for (const line of lines) {
    if (y > 275) {
      document.addPage();
      y = 20;
    }
    document.text(line, 15, y);
    y += 6;
  }
  if (preview) {
    for (let page = 1; page <= document.getNumberOfPages(); page += 1) {
      document.setPage(page);
      document.setFontSize(40);
      document.setTextColor(175);
      document.text("ПРЕДПРОСМОТР", 65, 180, { angle: 35 });
    }
  }
  return new Uint8Array(document.output("arraybuffer"));
}

async function workPdfContent(text: string) {
  const content = text.trim();
  if (content.length < 10 || content.length > 250_000) {
    throw new Error(
      "Validation error. The PDF result text length is out of range",
    );
  }
  const fontPath = resolve(
    dirname(require.resolve("@sps/shared-frontend-client-pdf")),
    "../assets/Manrope-wght.ttf",
  );
  const font = (await readFile(fontPath)).toString("base64");
  return { content, font };
}

export async function pdfChatDocument(executionId: string, text: string) {
  const { content, font } = await workPdfContent(text);
  return {
    name: "result.pdf",
    mimeType: "application/pdf",
    bytes: makePdf(executionId, content, font, false),
  };
}

export async function pdfOrderResult(
  executionId: string,
  text: string,
  { fullTextPreview = false }: { fullTextPreview?: boolean } = {},
) {
  const { content, font } = await workPdfContent(text);
  const excerptLength = Math.min(480, Math.floor(content.length / 2));
  const preview = fullTextPreview
    ? {
        name: "draft.txt",
        mimeType: "text/plain",
        bytes: Buffer.from(content),
      }
    : {
        name: "preview.pdf",
        mimeType: "application/pdf",
        bytes: makePdf(
          executionId,
          `${content.slice(0, excerptLength).trimEnd()}…`,
          font,
          true,
        ),
      };
  return {
    original: {
      name: "result.pdf",
      mimeType: "application/pdf",
      bytes: makePdf(executionId, content, font, false),
    },
    preview,
  };
}

export async function readOrderPdfText(bytes: Uint8Array) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const loading = getDocument({
    data: Uint8Array.from(bytes),
    useSystemFonts: false,
    useWasm: false,
    disableFontFace: true,
    stopAtErrors: true,
  });
  try {
    const pdf = await loading.promise;
    const pages: string[] = [];
    for (const pageNumber of Array.from(
      { length: pdf.numPages },
      (_, index) => index + 1,
    )) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items
        .filter((item) => "str" in item)
        .map((item) => item.str + (item.hasEOL ? "\n" : ""))
        .join("");
      pages.push(text);
    }
    return pages.join("\n").trim();
  } finally {
    await loading.destroy();
  }
}

export async function imageOrderResult(
  bytes: Uint8Array,
  { preserveOriginal = false }: { preserveOriginal?: boolean } = {},
) {
  const original = preserveOriginal
    ? bytes
    : await sharp(bytes).rotate().png().toBuffer();
  const image = sharp(original);
  const size = await image.metadata();
  if (preserveOriginal && size.format !== "png") {
    throw new Error("Validation error. The original image must be a PNG");
  }
  if (!size.width || !size.height || Math.max(size.width, size.height) < 16) {
    throw new Error(
      "Validation error. Result image is too small for a separate preview",
    );
  }
  const longestSide = Math.min(
    640,
    Math.floor(Math.max(size.width, size.height) / 2),
  );
  const thumbnail = await image
    .resize({ width: longestSide, height: longestSide, fit: "inside" })
    .png()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = thumbnail.info;
  const fontSize = Math.min(width / 6, height / 2, 64);
  const mark =
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <g transform="translate(${width / 2} ${height / 2}) rotate(-16)" opacity=".68">
      <rect x="${-fontSize * 2.5}" y="${-fontSize * 0.72}" width="${fontSize * 5}" height="${fontSize * 1.44}" rx="${fontSize / 6}" fill="#222"/>
      <text text-anchor="middle" y="${fontSize * 0.36}" font-family="sans-serif" font-size="${fontSize}" font-weight="bold" fill="white">PREVIEW</text>
    </g></svg>`);
  const preview = await sharp(thumbnail.data)
    .composite([{ input: mark }])
    .jpeg({ quality: 65 })
    .toBuffer();
  return {
    original: { name: "result.png", mimeType: "image/png", bytes: original },
    preview: { name: "preview.jpg", mimeType: "image/jpeg", bytes: preview },
  };
}
