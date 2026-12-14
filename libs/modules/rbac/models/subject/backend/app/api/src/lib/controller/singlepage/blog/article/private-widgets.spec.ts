import { Hono } from "hono";
import { Handler } from "./private-widgets";

const articleId = "61ed455d-8cce-458f-9992-a12e1fcb449a";
const roleId = "71ed455d-8cce-458f-9992-a12e1fcb449a";
const doc = JSON.stringify({
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "Private notes" }] },
  ],
});

function fixture() {
  const change = jest.fn(async () => ({ widgets: [], roles: [] }));
  const widgets = { change } as unknown as ConstructorParameters<
    typeof Handler
  >[0];
  const app = new Hono();
  const handler = new Handler(widgets);
  app.post("/:articleId", (c) => handler.settings(c));
  const request = (description: Record<string, string>) =>
    app.request(`/${articleId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        data: {
          action: "create",
          roleId,
          orderIndex: 1,
          title: { en: "Notes" },
          description,
        },
      }),
    });
  return { change, request };
}

it("keeps untranslated text empty when one locale contains a saved TipTap document", async () => {
  const { change, request } = fixture();
  const response = await request({ en: doc });
  expect(response.status).toBe(200);
  expect(change).toHaveBeenCalledWith(articleId, {
    action: "create",
    roleId,
    orderIndex: 1,
    title: { en: "Notes", ru: "" },
    description: { en: doc, ru: "" },
  });
});

const invalidDescriptions: Record<string, string>[] = [
  {},
  { en: "Plain text outside a TipTap document" },
  {
    en: JSON.stringify({
      type: "doc",
      content: [{ type: "image", attrs: { src: "/public/example" } }],
    }),
  },
];

it.each(invalidDescriptions)(
  "rejects changes without private rich text",
  async (description) => {
    const { change, request } = fixture();
    const response = await request(description);
    expect(response.status).toBe(422);
    expect(change).not.toHaveBeenCalled();
  },
);
