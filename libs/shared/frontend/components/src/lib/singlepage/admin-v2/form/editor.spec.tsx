/** @jest-environment jsdom */
/**
 * BDD Suite: Editing an existing Admin V2 record on a public page.
 * Given: a selected relation and its owning SDK.
 * When: an administrator loads, saves or deletes a record.
 * Then: only a confirmed mutation of that relation completes the editor.
 */
import { TextEncoder } from "node:util";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { Headers, Response } from "cross-fetch";
import { useForm } from "react-hook-form";
import {
  factory,
  Provider,
  queryClient,
} from "@sps/shared-frontend-client-api";
import { factory as serverFactory } from "@sps/shared-frontend-server-api";
import { Component as Form } from "./Component";
import { Component } from "./index";
import type { IComponentProps } from "./interface";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import { EditorContext, type IEditor } from "./editor";

jest.mock("server-only", () => ({}));

interface IRow {
  id: string;
  title?: string;
}

const route = "/api/test/items-to-tags";
const host = "https://public.test";
const clientApi = factory<IRow>({ queryClient, route, host });
const serverApi = serverFactory<IRow>({ route, host: "http://internal.test" });
const id = "aaaabbbb-1111-2222-3333-0123456789ab";
const nestedId = "ccccdddd-1111-2222-3333-0123456789ab";
const target: IEditor = {
  id,
  language: "en",
  module: "test",
  kind: "relation",
  name: "items-to-tags",
  consequence: "Both the item and tag will remain.",
  onSaved: jest.fn(),
  onDeleted: jest.fn(),
};

function Fields(props: IComponentProps<IRow>) {
  const form = useForm({ defaultValues: { title: props.data?.title } });
  const update = clientApi.update();
  const create = clientApi.create();
  const { status } = useGetAdminFormState({
    updateEntity: update,
    createEntity: create,
  });
  return (
    <Form
      variant="admin-v2-form"
      isServer={false}
      language={props.language}
      module="test"
      name="items-to-tags"
      type="relation"
      id={props.data?.id}
      form={form}
      status={status}
      saveLabel={props.data?.id === nestedId ? "Save nested" : "Save Changes"}
      footerStatus={update.data?.title}
      onSubmit={(data) => update.mutate({ id: props.data?.id, data })}
    >
      <input aria-label="Title" {...form.register("title")} />
      {props.children}
    </Form>
  );
}

function RecordForm({
  recordId,
  nested,
}: {
  recordId?: string;
  nested?: boolean;
}) {
  return (
    <Component
      language="en"
      variant="admin-v2-form"
      isServer={false}
      Provider={Provider}
      clientApi={clientApi}
      serverApi={serverApi}
      Component={Fields}
      data={recordId ? { id: recordId } : undefined}
    >
      {nested && (
        <section aria-label="Nested">
          <RecordForm recordId={nestedId} />
        </section>
      )}
    </Component>
  );
}

const request = jest.fn();
function response(data: unknown, status = 200) {
  return new Response(
    JSON.stringify(status === 200 ? { data } : { error: data }),
    {
      status,
      headers: { "Content-Type": "application/json" },
    },
  );
}
function openEditor(editor = target, nested = false) {
  render(
    <EditorContext.Provider value={editor}>
      <RecordForm recordId={editor.id} nested={nested} />
    </EditorContext.Provider>,
  );
}
function requests() {
  return request.mock.calls.map(([url, options]) => [
    options.method ?? "GET",
    url.split("?")[0],
  ]);
}

beforeAll(() => {
  Object.assign(globalThis, { fetch: request, Headers, TextEncoder });
  queryClient.setDefaultOptions({ queries: { retry: false } });
});
afterEach(() => {
  queryClient.clear();
  request.mockReset();
  jest.clearAllMocks();
});

it("keeps the parent open when a nested form saves, then confirms the selected update", async () => {
  request
    .mockResolvedValueOnce(response({ id, title: "Parent" }))
    .mockResolvedValueOnce(response({ id: nestedId, title: "Child" }))
    .mockResolvedValueOnce(response({ id: nestedId, title: "Changed" }))
    .mockResolvedValueOnce(response({ id, title: "Saved" }));
  openEditor(target, true);
  const nested = within(await screen.findByRole("region", { name: "Nested" }));
  await nested.findByDisplayValue("Child");
  expect(nested.queryByRole("button", { name: "Delete" })).toBeNull();
  fireEvent.click(nested.getByRole("button", { name: "Save nested" }));
  await nested.findByText("Changed");
  expect(target.onSaved).not.toHaveBeenCalled();
  const parent = screen.getByDisplayValue("Parent");
  fireEvent.change(parent, { target: { value: "Saved" } });
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
  await waitFor(() => expect(target.onSaved).toHaveBeenCalledTimes(1));
  expect(requests()).toEqual([
    ["GET", host + route + "/" + id],
    ["GET", host + route + "/" + nestedId],
    ["PATCH", host + route + "/" + nestedId],
    ["PATCH", host + route + "/" + id],
  ]);
});

it("preserves drafts on cancel and sends only one DELETE for the relation while pending", async () => {
  let resolve!: (value: Response) => void;
  request
    .mockResolvedValueOnce(response({ id, title: "Initial" }))
    .mockReturnValueOnce(
      new Promise<Response>((done) => {
        resolve = done;
      }),
    );
  openEditor();
  const field = await screen.findByDisplayValue("Initial");
  fireEvent.change(field, { target: { value: "Draft" } });
  const trigger = screen.getByRole("button", { name: "Delete" });
  fireEvent.click(trigger);
  const dialog = within(
    screen.getByRole("alertdialog", {
      name: "Delete relation test / items-to-tags?",
    }),
  );
  expect(dialog.getByText(id)).toBeTruthy();
  expect(dialog.getByText(target.consequence)).toBeTruthy();
  fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));
  expect(screen.getByDisplayValue("Draft")).toBe(field);
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(trigger);
  const confirm = screen.getByRole("button", { name: "Delete" });
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  expect(target.onDeleted).not.toHaveBeenCalled();
  resolve(response({ id }));
  await waitFor(() => expect(target.onDeleted).toHaveBeenCalledTimes(1));
  expect(requests()).toEqual([
    ["GET", host + route + "/" + id],
    ["DELETE", host + route + "/" + id],
  ]);
});

it.each(["Save Changes", "Delete"])(
  "keeps %s open when the API denies access",
  async (action) => {
    request
      .mockResolvedValueOnce(response({ id }))
      .mockResolvedValueOnce(response("Access denied", 403));
    openEditor();
    fireEvent.click(await screen.findByRole("button", { name: action }));
    if (action === "Delete")
      fireEvent.click(screen.getByRole("button", { name: action }));
    await screen.findByText("Access denied");
    expect(target.onSaved).not.toHaveBeenCalled();
    expect(target.onDeleted).not.toHaveBeenCalled();
  },
);

it.each<{ data: unknown; status?: number; canEdit?: IEditor["canEdit"] }>([
  { data: "Forbidden", status: 403 },
  { data: null },
  { data: { id: nestedId } },
  {
    data: { id, title: "Locked" },
    canEdit: (row: IRow) => row.title !== "Locked",
  },
])(
  "ends loading without offering creation or mutation for $data",
  async ({ data, status, canEdit }) => {
    request.mockResolvedValueOnce(response(data, status));
    openEditor({ ...target, canEdit });
    await screen.findByRole("alert");
    expect(screen.queryByRole("button")).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  },
);

it("does not start creation or a request without a selected ID", () => {
  openEditor({ ...target, id: "" });
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
  expect(request).not.toHaveBeenCalled();
});

it.each<Partial<IEditor>>([
  { module: "other" },
  { name: "tags-to-items" },
  { kind: "model" },
])(
  "blocks a form for a different target even with the same ID (%j)",
  async (scope) => {
    request.mockResolvedValueOnce(response({ id }));
    openEditor({ ...target, ...scope });
    await screen.findByRole("alert");
    expect(screen.queryByRole("button")).toBeNull();
  },
);

it("keeps a regular Admin V2 edit free of editor actions", async () => {
  request.mockResolvedValueOnce(response({ id }));
  render(<RecordForm recordId={id} />);
  await screen.findByRole("button", { name: "Save Changes" });
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
});

it.each(["Save Changes", "Delete"])(
  "does not dismiss %s for another record's response",
  async (action) => {
    request
      .mockResolvedValueOnce(response({ id }))
      .mockResolvedValueOnce(response({ id: nestedId }));
    openEditor();
    fireEvent.click(await screen.findByRole("button", { name: action }));
    if (action === "Delete")
      fireEvent.click(screen.getByRole("button", { name: action }));
    await screen.findByText(/API returned a different record/);
    expect(target.onSaved).not.toHaveBeenCalled();
    expect(target.onDeleted).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledTimes(2);
  },
);
