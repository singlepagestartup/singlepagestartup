/**
 * @jest-environment jsdom
 *
 * BDD Scenario: an administrator creates and edits product items through the
 * shared Admin V2 form (#240).
 * Given: an administrator with write access opens a new item form.
 * When: they save a public item, create a private item, and retry a refused edit.
 * Then: the form displays the correct mode, sends the chosen public GET option
 * on creation, disables saving while pending, and reopens both saved values.
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useForm } from "react-hook-form";
import {
  factory,
  PublicReadPermissionProvider,
  Provider,
  queryClient,
} from "@sps/shared-frontend-client-api";
import { factory as serverFactory } from "@sps/shared-frontend-server-api";
import { useGetAdminFormState } from "@sps/shared-frontend-client-hooks";
import { FormField } from "@sps/ui-adapter";
import { Toaster } from "@sps/ui-adapter/toast";
import { Component as FormReader } from "@sps/shared-frontend-components/singlepage/admin-v2/form";
import { Component as Form } from "@sps/shared-frontend-components/singlepage/admin-v2/form/Component";
import type { IComponentProps } from "./interface";

// Jest resolves both runtime branches of the shared Next.js form.
jest.mock("server-only", () => ({}));

interface IItemFields {
  title: string;
  description: string;
}

interface IItem extends Partial<IItemFields> {
  id: string;
}

const host = "https://public.test";
const route = "/api/test/product-items";
const api = factory<IItem>({ host, route, queryClient });
const serverApi = serverFactory<IItem>({
  host: "https://internal.test",
  route,
});
const publicId = "00000000-0000-4000-8000-000000000001";
const privateId = "00000000-0000-4000-8000-000000000002";
const token = `e30.${Buffer.from(JSON.stringify({ sub: "administrator" })).toString("base64url")}.test`;
const publicPermission = "Create a public GET permission";
const refusalMessage = "Conflict error. The item could not be updated.";

// The shared form is a generic reader and layout. Its consumer supplies the
// fields, model route and mutation. This minimal consumer uses the same public
// form contract, SDK factory, mutation state hook and field adapter as models.
function ItemFields(props: IComponentProps<IItem>) {
  const form = useForm<IItemFields>({
    defaultValues: {
      title: props.data?.title ?? "",
      description: props.data?.description ?? "",
    },
  });
  const createEntity = api.create();
  const updateEntity = api.update({ id: props.data?.id ?? "" });
  const { status } = useGetAdminFormState({ createEntity, updateEntity });

  function onSubmit(data: IItemFields) {
    if (props.data?.id) updateEntity.mutate({ id: props.data.id, data });
    else createEntity.mutate({ data });
  }

  return (
    <Form
      variant="admin-v2-form"
      isServer={false}
      language="en"
      module="test"
      name="product-item"
      type="model"
      id={props.data?.id}
      form={form}
      status={status}
      onSubmit={onSubmit}
    >
      <FormField
        ui="shadcn"
        type="text"
        label="Title"
        name="title"
        form={form}
        required
      />
      <FormField
        ui="shadcn"
        type="text"
        label="Description"
        name="description"
        form={form}
      />
    </Form>
  );
}

const grantPublicRead = jest.fn();

function ItemForm({ id }: { id?: string }) {
  return (
    <PublicReadPermissionProvider value={grantPublicRead}>
      <FormReader
        key={id ?? "create"}
        variant="admin-v2-form"
        isServer={false}
        language="en"
        data={id ? { id } : undefined}
        clientApi={api}
        serverApi={serverApi}
        Provider={Provider}
        Component={ItemFields}
      />
    </PublicReadPermissionProvider>
  );
}

interface IWrite {
  id: string;
  method: "POST" | "PATCH";
  publicRead: string | null;
  data: IItemFields;
}

function serveItems() {
  let releaseCreate: () => void = () => {};
  const createGate = new Promise<void>((resolve) => {
    releaseCreate = resolve;
  });
  const records = new Map<string, IItem>();
  const writes: IWrite[] = [];
  const reads: string[] = [];
  const unexpected: string[] = [];
  let refuseEdit = true;
  const reply = (data: unknown, status = 200) =>
    new Response(JSON.stringify(status === 200 ? { data } : { error: data }), {
      status,
      headers: { "Content-Type": "application/json" },
    });

  jest.spyOn(globalThis, "fetch").mockImplementation(async (input, options) => {
    const { origin, pathname, searchParams } = new URL(String(input));
    const method = options?.method ?? "GET";
    const authorized =
      new Headers(options?.headers).get("Authorization") === `Bearer ${token}`;
    if (origin === host && authorized) {
      const id = pathname.slice(route.length + 1);
      if (
        method === "GET" &&
        pathname === `${route}/${id}` &&
        records.has(id)
      ) {
        reads.push(id);
        return reply(records.get(id));
      }
      if (
        (method === "POST" && pathname === route) ||
        (method === "PATCH" && pathname === `${route}/${id}` && records.has(id))
      ) {
        const body = options?.body as FormData;
        const data = JSON.parse(String(body.get("data"))) as IItemFields;
        const recordId =
          method === "POST" ? (records.size === 0 ? publicId : privateId) : id;
        writes.push({
          id: recordId,
          method,
          publicRead: searchParams.get("publicRead"),
          data,
        });
        if (method === "POST" && recordId === publicId) await createGate;
        if (method === "PATCH" && refuseEdit) {
          refuseEdit = false;
          return reply(refusalMessage, 409);
        }
        const item = { ...data, id: recordId };
        records.set(recordId, item);
        return reply(item);
      }
    }
    unexpected.push(`${method} ${origin}${pathname}`);
    return reply("Unexpected request", 403);
  });
  return { releaseCreate, writes, reads, unexpected };
}

function change(label: string, value: string) {
  fireEvent.change(screen.getByRole("textbox", { name: label }), {
    target: { value },
  });
}

function expectFields(fields: IItemFields) {
  expect(
    (screen.getByRole("textbox", { name: "Title" }) as HTMLInputElement).value,
  ).toBe(fields.title);
  expect(
    (screen.getByRole("textbox", { name: "Description" }) as HTMLInputElement)
      .value,
  ).toBe(fields.description);
}

function action(name: string) {
  return screen.getByRole<HTMLButtonElement>("button", { name });
}

function permission() {
  return screen.getByRole<HTMLButtonElement>("checkbox", {
    name: publicPermission,
  });
}

const oldDefaultOptions = queryClient.getDefaultOptions();

beforeEach(() => {
  document.cookie = `rbac.subject.jwt=${token}; path=/`;
  queryClient.setDefaultOptions({
    queries: { retry: false },
    mutations: { retry: false },
  });
  // jsdom does not implement the media query used by the real Toaster.
  window.matchMedia = jest.fn().mockReturnValue({
    matches: false,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
  });
});

afterEach(() => {
  cleanup();
  queryClient.clear();
  queryClient.setDefaultOptions(oldDefaultOptions);
  document.cookie = "rbac.subject.jwt=; max-age=0; path=/";
  jest.restoreAllMocks();
});

it("creates public and private items, then retries a refused edit and reopens the saved record", async () => {
  const http = serveItems();
  const publicFields = { title: "Pencil", description: "Graphite" };
  const privateFields = { title: "Notebook", description: "Private notes" };
  const updatedFields = { title: "Sketchbook", description: "Revised notes" };
  const create = render(<ItemForm />);
  try {
    const heading = screen.getByRole("heading", {
      name: "Create Product Item",
    });
    expect(heading.closest("[data-model]")?.hasAttribute("data-id")).toBe(
      false,
    );
    expect(permission().getAttribute("aria-checked")).toBe("true");
    fireEvent.click(action("Create"));
    await screen.findByText("This field is required.");
    expect(http.writes).toEqual([]);

    change("Title", publicFields.title);
    change("Description", publicFields.description);
    fireEvent.click(action("Create"));
    await screen.findByRole("button", { name: "Saving..." });
    expect(action("Saving...").disabled).toBe(true);
    expect(permission().disabled).toBe(true);
    fireEvent.click(action("Saving..."));
    expect(http.writes).toEqual([
      { id: publicId, method: "POST", publicRead: null, data: publicFields },
    ]);
    expect(grantPublicRead).not.toHaveBeenCalled();
    http.releaseCreate();
    await waitFor(() => expect(action("Create").disabled).toBe(false));
  } finally {
    http.releaseCreate();
    create.unmount();
  }
  expect(grantPublicRead.mock.calls).toEqual([[{ route, id: publicId }]]);

  const another = render(<ItemForm />);
  expect(permission().getAttribute("aria-checked")).toBe("true");
  fireEvent.click(permission());
  expect(permission().getAttribute("aria-checked")).toBe("false");
  change("Title", privateFields.title);
  change("Description", privateFields.description);
  fireEvent.click(action("Create"));
  await waitFor(() => expect(http.writes).toHaveLength(2));
  await waitFor(() => expect(action("Create").disabled).toBe(false));
  expect(http.writes[1]).toEqual({
    id: privateId,
    method: "POST",
    publicRead: null,
    data: privateFields,
  });
  expect(grantPublicRead).toHaveBeenCalledTimes(1);
  another.unmount();

  const publicEdit = render(<ItemForm id={publicId} />);
  await screen.findByRole("heading", { name: "Update Product Item" });
  expectFields(publicFields);
  expect(screen.getByText(publicId)).toBeTruthy();
  expect(screen.queryByRole("checkbox", { name: publicPermission })).toBeNull();
  expect(http.reads).toEqual([publicId]);
  publicEdit.unmount();

  const editor = render(
    <>
      <Toaster />
      <ItemForm id={privateId} />
    </>,
  );
  const editHeading = await screen.findByRole("heading", {
    name: "Update Product Item",
  });
  expect(
    editHeading.closest("[data-model=product-item]")?.getAttribute("data-id"),
  ).toBe(privateId);
  expect(screen.getByText(privateId)).toBeTruthy();
  expect(screen.queryByRole("checkbox", { name: publicPermission })).toBeNull();
  expectFields(privateFields);
  change("Title", updatedFields.title);
  change("Description", updatedFields.description);
  fireEvent.click(action("Save Changes"));
  await screen.findByText(refusalMessage);
  await waitFor(() => expect(action("Save Changes").disabled).toBe(false));
  expectFields(updatedFields);

  const persistedBeforeRetry = await api
    .findByIdQuery({ id: privateId })
    .queryFn();
  expect(persistedBeforeRetry).toEqual({ id: privateId, ...privateFields });
  fireEvent.click(action("Save Changes"));
  await waitFor(() => expect(http.writes).toHaveLength(4));
  await waitFor(() => expect(action("Save Changes").disabled).toBe(false));
  const update = {
    id: privateId,
    method: "PATCH",
    publicRead: null,
    data: updatedFields,
  };
  expect(http.writes.slice(2)).toEqual([update, update]);
  editor.unmount();

  render(<ItemForm id={privateId} />);
  await screen.findByRole("heading", { name: "Update Product Item" });
  await waitFor(() =>
    expect(http.reads).toEqual([publicId, privateId, privateId, privateId]),
  );
  expectFields(updatedFields);
  expect(screen.queryByRole("checkbox", { name: publicPermission })).toBeNull();
  expect(http.unexpected).toEqual([]);
});
