import { parse, stringify } from "yaml";
import { z } from "zod";

const text = z.string().trim().min(1).max(500);
const label = text.max(80);
const link = text.refine((value) => {
  if (/[\s\\\p{Cc}]/u.test(value)) return false;
  try {
    decodeURIComponent(value);
    const url = new URL(value, "https://studio.invalid");
    return (
      (value.startsWith("/") && !value.startsWith("//")) ||
      (/^https:\/\//i.test(value) && !url.username && !url.password) ||
      /^(mailto|tel):.+/i.test(value)
    );
  } catch {
    return false;
  }
}, "Укажите путь от / или ссылку https, mailto либо tel.");
const action = { action: label, href: link };
const block = { title: label };
const item = z.strictObject({ title: label, description: text });
export const itemLimits = {
  steps: 6,
  faq: 12,
  metrics: 4,
  chart: 12,
  timeline: 12,
  records: 100,
} as const;
export const blockLimit = 24;
const collection = <T extends z.ZodType>(entry: T, max: number) =>
  z.array(entry).min(1).max(max);
export const artwork = text.regex(
  /^\/workspace-assets\/(singlepage|startup)\/(?:[\w-]+\/)*[\w.-]+\.(?:png|webp|jpe?g|avif)$/i,
  "Укажите путь к фотографии в /workspace-assets/singlepage/ или /workspace-assets/startup/.",
);

export const pageBlock = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("navigation"), ...block }),
  z.strictObject({
    type: z.literal("hero"),
    ...block,
    description: text,
    image: artwork,
    alt: text,
    ...action,
  }),
  z.strictObject({
    type: z.literal("steps"),
    ...block,
    items: collection(item, itemLimits.steps),
  }),
  z.strictObject({
    type: z.literal("faq"),
    ...block,
    items: collection(item, itemLimits.faq),
  }),
  z.strictObject({
    type: z.literal("contact"),
    ...block,
    description: text,
    ...action,
  }),
  z.strictObject({ type: z.literal("heading"), ...block, description: text }),
  z.strictObject({
    type: z.literal("metrics"),
    ...block,
    items: collection(
      z.strictObject({ title: label, value: label, note: label }),
      itemLimits.metrics,
    ),
  }),
  z.strictObject({
    type: z.literal("chart"),
    ...block,
    unit: label,
    items: collection(
      z.strictObject({
        label: label.max(24),
        value: z.number().min(0).max(Number.MAX_SAFE_INTEGER),
      }),
      itemLimits.chart,
    ),
  }),
  z.strictObject({
    type: z.literal("timeline"),
    ...block,
    items: collection(item.extend({ date: label }), itemLimits.timeline),
  }),
  z.strictObject({
    type: z.literal("records"),
    ...block,
    items: collection(
      z.strictObject({
        title: label,
        category: label,
        detail: label,
        status: label.max(24),
        tone: z.enum(["neutral", "review", "success", "archived"]),
      }),
      itemLimits.records,
    ),
  }),
]);

export const blockPage = z.strictObject({
  version: z.literal(1),
  density: z.enum(["compact", "comfortable"]).optional(),
  blocks: collection(pageBlock, blockLimit),
});
export type PageBlock = z.infer<typeof pageBlock>;
export type BlockPage = z.infer<typeof blockPage>;
export type BlockOf<T extends PageBlock["type"]> = Extract<
  PageBlock,
  { type: T }
>;

export const pageSourceLimit = 256 * 1024;

export function parseBlockPage(source: string, file: string): BlockPage {
  if (new TextEncoder().encode(source).length > pageSourceLimit)
    throw new Error(`${file} — размер страницы превышает 256 КБ.`);
  let values: unknown;
  try {
    values = parse(source, { maxAliasCount: 0 });
  } catch {
    throw new Error(`${file} — проверьте отступы и синтаксис YAML.`);
  }
  const result = blockPage.safeParse(values);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new Error(
      `${file} — ${issue.path.join(".") || "page"} — ${issue.message}`,
    );
  }
  return result.data;
}

export function serializeBlockPage(page: BlockPage) {
  const source = stringify(blockPage.parse(page), {
    lineWidth: 0,
    aliasDuplicateObjects: false,
  });
  if (new TextEncoder().encode(source).length > pageSourceLimit)
    throw new Error("Сократите страницу до 256 КБ.");
  return source;
}
