/**
 * BDD Suite: Website Builder buttons in Host Markdown
 * Given a stored Button variant with a guest Markdown policy
 * When Host serializes the projected blocks
 * Then it emits a localized link without opening its destination
 */
import { api as hostModulePageApi } from "@sps/host/models/page/sdk/server";
import { pageContentResponseSchema } from "@sps/host/models/page/sdk/model";
import {
  ContentDocument,
  createContentPolicy,
  defaultContentLimits,
} from "@sps/shared-frontend-api/markdown";
import { content as button } from "@sps/website-builder/models/button/frontend/markdown";
import { markdownPage } from "./markdown";

jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  NEXT_PUBLIC_HOST_SERVICE_URL: "https://site.test",
}));

jest.mock(
  "@sps/website-builder/models/button/frontend/markdown/src/lib/startup/variants",
  () => ({
    content: {
      variants: {
        "secondary-caption": { fields: { action: { titleField: "subtitle" } } },
      },
    },
  }),
);

afterEach(() => {
  jest.restoreAllMocks();
});

/** BDD Scenario: Inherited and Startup Button variants emit localized links. */
it.each([
  {
    variant: "action",
    label: "Открыть [проект]",
    markdownLabel: "Открыть \\[проект\\]",
  },
  {
    variant: "secondary-caption",
    label: "Начать [работу]",
    markdownLabel: "Начать \\[работу\\]",
  },
])(
  "renders Button $variant as a localized link without opening it",
  async ({ variant, label, markdownLabel }) => {
    const fetch = jest
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Unexpected request"));
    const policy = createContentPolicy({
      "website-builder": { models: { button }, relations: {} },
    });
    const pathname = "/ru/framework";
    const document = new ContentDocument(
      policy,
      defaultContentLimits,
      pathname,
      "ru",
    );
    const content = await document.blocks("website-builder/models/button", {
      id: "10000000-0000-4000-8000-000000000001",
      variant,
      title: { en: "Open [project]", ru: "Открыть [проект]" },
      subtitle: { en: "Start [work]", ru: "Начать [работу]" },
      url: "/registration?via=markdown#start",
    });
    const expectedBlocks = [
      {
        type: "link",
        text: label,
        href: "/ru/registration?via=markdown#start",
      },
    ];
    expect(content?.blocks).toEqual(expectedBlocks);
    if (!content) {
      throw new Error("Missing Button projection");
    }

    const readPage = jest
      .spyOn(hostModulePageApi, "content")
      .mockResolvedValue({
        language: "ru",
        ...content,
      });
    const response = await markdownPage(pathname, "ru", "GET");

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "text/markdown; charset=utf-8",
    );
    expect(response.headers.get("Content-Language")).toBe("ru");
    expect((await response.text()).split("\n\n").at(-1)).toBe(
      `[${markdownLabel}](<https://site.test/ru/registration?via=markdown#start>)\n`,
    );
    expect(readPage).toHaveBeenCalledWith({ url: pathname });
    expect(fetch).not.toHaveBeenCalled();
  },
);

/** BDD Scenario: Host omits an unsafe destination supplied in a content response. */
it("drops a link when the content API supplies a URL with credentials", async () => {
  jest.spyOn(hostModulePageApi, "content").mockResolvedValue({
    language: "ru",
    blocks: [
      { type: "paragraph", text: "Публичное описание" },
      {
        type: "link",
        text: "Close account",
        href: "https://reader:password@site.test/ru/account",
      },
    ],
  });

  const response = await markdownPage("/ru/framework", "ru", "GET");

  expect(response.status).toBe(200);
  expect((await response.text()).split("\n\n").at(-1)).toBe(
    "Публичное описание\n",
  );
});

it("serializes public images with escaped labels and empty decorative alt", async () => {
  const data = {
    language: "ru",
    blocks: [
      {
        type: "image",
        src: "/public/hero(test).webp",
        alt: "Открыть [проект]",
      },
      { type: "image", src: "https://cdn.site.test/mark.svg", alt: "" },
    ],
  } as const;
  expect(pageContentResponseSchema.safeParse({ data }).success).toBe(true);
  jest.spyOn(hostModulePageApi, "content").mockResolvedValue({
    ...data,
    blocks: [...data.blocks],
  });
  const response = await markdownPage("/ru/framework", "ru", "GET");

  expect(response.status).toBe(200);
  expect(await response.text()).toContain(
    "![Открыть \\[проект\\]](<https://site.test/public/hero(test).webp>)\n\n" +
      "![](<https://cdn.site.test/mark.svg>)",
  );
});

it.each([
  "javascript:alert(1)",
  "//cdn.site.test/hero.webp",
  "https://reader:password@cdn.site.test/hero.webp",
  "https://cdn.site.test/hero.webp?X-Amz-Signature=private",
  "/public/hero.webp#token",
])(
  "rejects unsafe image source %s in the response schema and Host",
  async (src) => {
    const unsafe = { type: "image", src, alt: "Private image" } as const;
    expect(
      pageContentResponseSchema.safeParse({
        data: { language: "ru", blocks: [unsafe] },
      }).success,
    ).toBe(false);
    jest.spyOn(hostModulePageApi, "content").mockResolvedValue({
      language: "ru",
      blocks: [{ type: "paragraph", text: "Public body" }, unsafe],
    });
    const response = await markdownPage("/ru/framework", "ru", "GET");

    expect(response.status).toBe(200);
    expect((await response.text()).split("\n\n").at(-1)).toBe("Public body\n");
  },
);
