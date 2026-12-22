import sharp from "sharp";
import { imageOrderResult, pdfOrderResult } from "./index";

it("retains the provider's exact PNG bytes and adds a visible watermark to the downscaled preview", async () => {
  const providerImage = await sharp({
    create: {
      width: 768,
      height: 1024,
      channels: 4,
      background: "#4B6D8E80",
    },
  })
    .png({ compressionLevel: 0 })
    .toBuffer();
  const result = await imageOrderResult(providerImage);
  expect(result.original.bytes).toEqual(providerImage);
  expect(await sharp(result.preview.bytes).metadata()).toMatchObject({
    format: "jpeg",
    width: 384,
    height: 512,
  });
  const center = await sharp(result.preview.bytes)
    .extract({ left: 96, top: 208, width: 192, height: 96 })
    .greyscale()
    .raw()
    .toBuffer();
  expect(center.filter((pixel) => pixel > 140).length).toBeGreaterThan(500);
});

it("marks each page of the PDF preview while preserving the complete original", async () => {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const sample =
    Array.from({ length: 130 }, (_, i) => String(i)).join("\n") +
    "\nProtected original ending";
  const result = await pdfOrderResult("preview-test", sample);
  async function pageTexts(bytes: Uint8Array) {
    const document = getDocument({
      data: Uint8Array.from(bytes),
      useSystemFonts: false,
    });
    const pdf = await document.promise;
    try {
      const pages: string[] = [];
      for (let i = 1; i <= pdf.numPages; i += 1) {
        const content = await (await pdf.getPage(i)).getTextContent();
        pages.push(
          content.items
            .map((item) => ("str" in item ? item.str : ""))
            .join(" "),
        );
      }
      return pages;
    } finally {
      await document.destroy();
    }
  }
  const previewPages = await pageTexts(result.preview.bytes);
  expect(previewPages.length).toBeGreaterThan(1);
  expect(previewPages.every((page) => page.includes("ПРЕДПРОСМОТР"))).toBe(
    true,
  );
  expect(previewPages.join(" ")).not.toContain("Protected original ending");
  const original = (await pageTexts(result.original.bytes)).join(" ");
  expect(original).toContain("Protected original ending");
  expect(original).not.toContain("ПРЕДПРОСМОТР");
});
