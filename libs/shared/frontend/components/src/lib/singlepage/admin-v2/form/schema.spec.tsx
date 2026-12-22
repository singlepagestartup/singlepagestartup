/** @jest-environment jsdom */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { Headers, Response } from "cross-fetch";
import { TextEncoder, TextDecoder } from "node:util";
import { z } from "zod";
import {
  factory,
  Provider,
  queryClient,
} from "@sps/shared-frontend-client-api";
import { SchemaForm } from "./schema";
import { EditorContext, type IEditor } from "./editor";

const route = "/api/probe/records";
const host = "https://public.sps.test";
const id = "00000000-0000-4000-8000-000000000001";
const firstId = "00000000-0000-4000-8000-000000000002";
const secondId = "00000000-0000-4000-8000-000000000003";
const schema = z.object({
  id: z.uuid().optional(),
  relatedId: z.uuid(),
  title: z.string(),
  revision: z.number().int(),
  scheduledAt: z.date().optional(),
  visible: z.boolean(),
  configuration: z.json(),
  tags: z.array(z.string()),
  note: z.string().nullable().optional(),
  variant: z.string().default("default"),
});
const api = factory<z.output<typeof schema> & { id: string }>({
  host,
  route,
  queryClient,
});

const saved = {
  id,
  relatedId: firstId,
  title: "Initial",
  revision: 1,
  scheduledAt: "2026-01-01T10:00:00.000Z",
  visible: true,
  configuration: {},
  tags: ["saved"],
  note: "Saved",
  variant: "legacy",
};
const fetchMock = jest.fn();
const props = {
  language: "en",
  module: "probe",
  name: "record",
  type: "relation" as const,
  schema,
  api,
  Provider,
  variants: ["default", "hidden"],
};

beforeEach(() => {
  queryClient.setDefaultOptions({
    queries: { retry: false },
    mutations: { retry: false },
  });
  Object.assign(globalThis, {
    fetch: fetchMock,
    Headers,
    Response,
    TextEncoder,
    TextDecoder,
  });
  fetchMock.mockImplementation(async (request, options) => {
    const data =
      options?.body instanceof FormData
        ? JSON.parse(options.body.get("data") as string)
        : {};
    return new Response(JSON.stringify({ data: { ...saved, ...data } }), {
      headers: { "Content-Type": "application/json" },
    });
  });
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  fetchMock.mockReset();
});

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label, { exact: true }), {
    target: { value },
  });
}
function mutation(method: string) {
  return fetchMock.mock.calls.find(([, options]) => options?.method === method);
}

it("creates a related record with typed UUID, text, integer, date, boolean, JSON, null and default", async () => {
  render(<SchemaForm {...props} />);
  change("Related Id", firstId);
  change("Title", "New record");
  change("Revision", "2");
  change("Scheduled At", "2026-12-01T12:00:00Z");
  change("Visible", "false");
  change("Tags", "[]");
  change("Configuration", '{"token":"text","enabled":true}');
  fireEvent.click(screen.getByRole("button", { name: "Create" }));
  await waitFor(() => expect(mutation("POST")).toBeTruthy());
  await waitFor(() => expect(queryClient.isMutating()).toBe(0));
  const [request, options] = mutation("POST")!;
  expect(new URL(String(request)).pathname).toBe(route);
  expect(new URL(String(request)).searchParams.get("publicRead")).toBe("false");
  expect(JSON.parse((options?.body as FormData).get("data") as string)).toEqual(
    {
      relatedId: firstId,
      title: "New record",
      revision: 2,
      scheduledAt: "2026-12-01T12:00:00.000Z",
      visible: false,
      configuration: { token: "text", enabled: true },
      tags: [],
      note: null,
      variant: "default",
    },
  );
});

it("patches only the changed UUID and nullable field, preserving the saved legacy variant", async () => {
  render(<SchemaForm {...props} data={{ id }} />);
  await screen.findByDisplayValue(firstId);
  expect(
    (screen.getByLabelText("Variant", { exact: true }) as HTMLSelectElement)
      .value,
  ).toBe("legacy");
  change("Related Id", secondId);
  change("Note", "");
  change("Tags", "[]");
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() => expect(mutation("PATCH")).toBeTruthy());
  const [request, options] = mutation("PATCH")!;
  expect(new URL(String(request)).pathname).toBe(`${route}/${id}`);
  expect(JSON.parse((options?.body as FormData).get("data") as string)).toEqual(
    { relatedId: secondId, note: null, tags: [] },
  );
});

function openVisualEditor(overrides: Partial<IEditor> = {}) {
  const editor: IEditor = {
    id,
    language: "en",
    module: props.module,
    name: props.name,
    kind: props.type,
    consequence: "The related records will remain.",
    onSaved: jest.fn(),
    onDeleted: jest.fn(),
    onPending: jest.fn(),
    ...overrides,
  };
  render(
    <EditorContext.Provider value={editor}>
      <SchemaForm {...props} data={{ id }} />
    </EditorContext.Provider>,
  );
  return editor;
}

it("reports a selected schema relation save and confirmed deletion through the visual editor", async () => {
  const editor = openVisualEditor({ canEdit: (row) => row.id === id });
  await screen.findByDisplayValue(firstId);
  change("Title", "New title");
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() => expect(editor.onSaved).toHaveBeenCalledTimes(1));
  expect(editor.onDeleted).not.toHaveBeenCalled();
  const [request, options] = mutation("PATCH")!;
  expect(new URL(String(request)).pathname).toBe(`${route}/${id}`);
  expect(JSON.parse((options?.body as FormData).get("data") as string)).toEqual(
    { title: "New title" },
  );
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  const dialog = within(screen.getByRole("alertdialog"));
  expect(dialog.getByText(id)).toBeTruthy();
  expect(dialog.getByText(editor.consequence)).toBeTruthy();
  expect(mutation("DELETE")).toBeUndefined();
  fireEvent.click(dialog.getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(editor.onDeleted).toHaveBeenCalledTimes(1));
  const [deletion] = mutation("DELETE")!;
  expect(new URL(String(deletion)).pathname).toBe(`${route}/${id}`);
});

it("rejects a matching record ID when its saved endpoint no longer matches the selected placement", async () => {
  const editor = openVisualEditor({
    canEdit: (row) => Reflect.get(row, "relatedId") === secondId,
  });
  await screen.findByText("This record isn’t available for editing.");
  expect(screen.queryByLabelText("Related Id")).toBeNull();
  expect(screen.queryByRole("button", { name: "Save Changes" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  expect(editor.onSaved).not.toHaveBeenCalled();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("does not reveal fields or offer mutations when the selected operator read is denied", async () => {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify({ error: "Access denied" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    }),
  );
  const editor = openVisualEditor();
  await screen.findByText("This record isn’t available for editing.");
  expect(screen.queryByLabelText("Note")).toBeNull();
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  expect(editor.onSaved).not.toHaveBeenCalled();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("does not request another model or relation with the same ID in the visual editor", () => {
  openVisualEditor({ name: "other-record" });
  expect(
    screen.getByText("This record isn’t available for editing."),
  ).toBeTruthy();
  expect(fetchMock).not.toHaveBeenCalled();
});
