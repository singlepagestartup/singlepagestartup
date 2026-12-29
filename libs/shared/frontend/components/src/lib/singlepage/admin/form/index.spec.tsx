/** @jest-environment jsdom */
/**
 * BDD Suite: Record visibility in the admin form.
 * Given: an administrator creating a record with a project visibility default.
 * When: the administrator selects public access or opens an existing nested record.
 * Then: the form requests a public GET permission only for the selected new record.
 */
import { TextEncoder } from "node:util";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { actions } from "@sps/shared-frontend-api";
import {
  factory,
  Provider,
  queryClient,
  RecordCreationProvider,
  PublicReadPermissionProvider,
  useRecordCreation,
} from "@sps/shared-frontend-client-api";
import { factory as serverFactory } from "@sps/shared-frontend-server-api";
import { Component as Form } from "./Component";
import { Component } from "./index";
import type { IComponentProps } from "./interface";

jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@sps/shared-frontend-api", () => ({
  actions: { create: jest.fn(), findById: jest.fn() },
}));

interface IRow {
  id: string;
}

const route = "/api/test/items";
const host = "http://api.test";
const clientApi = factory<IRow>({ queryClient, route, host });
const serverApi = serverFactory<IRow>({ route, host });
const label = "Создать публичное GET-разрешение";

beforeAll(() => {
  Object.assign(globalThis, { TextEncoder });
});

function Fields(props: IComponentProps<IRow, string>) {
  const creation = useRecordCreation();
  const create = clientApi.create();
  const form = useForm();
  return (
    <Form
      language={props.language}
      variant={props.variant}
      isServer={false}
      module="test"
      name="item"
      id={props.data?.id ?? props.id}
      form={form}
      onSubmit={() => create.mutate({ data: { title: "Test" } })}
    >
      <output>{creation?.route ?? "No creation context"}</output>
    </Form>
  );
}

function AdminForm(
  props: Pick<
    IComponentProps<IRow, string>,
    "data" | "id" | "defaultPublicRead"
  >,
) {
  return (
    <Component
      language="ru"
      variant="admin-form"
      isServer={false}
      Provider={Provider}
      clientApi={clientApi}
      serverApi={serverApi}
      Component={Fields}
      data={props.data}
      id={props.id}
      defaultPublicRead={props.defaultPublicRead}
    />
  );
}

afterEach(() => {
  queryClient.clear();
  jest.clearAllMocks();
});

it.each([true, false])(
  "requests a public GET permission after saving when checked=%s",
  async (publicRead) => {
    jest.mocked(actions.create).mockResolvedValue({ id: "created" });
    const grantPublicRead = jest.fn();
    render(
      <PublicReadPermissionProvider value={grantPublicRead}>
        <RecordCreationProvider route={route} defaultPublicRead={false}>
          <AdminForm />
        </RecordCreationProvider>
      </PublicReadPermissionProvider>,
    );
    expect(screen.getByText(route)).toBeTruthy();
    const checkbox = screen.getByRole("checkbox", { name: label });
    expect(checkbox.getAttribute("aria-checked")).toBe("true");
    if (!publicRead) fireEvent.click(checkbox);
    expect(checkbox.getAttribute("aria-checked")).toBe(String(publicRead));
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() =>
      expect(actions.create).toHaveBeenCalledWith(
        expect.objectContaining({
          route,
          params: undefined,
          data: { title: "Test" },
        }),
      ),
    );
    await waitFor(() => expect(queryClient.isMutating()).toBe(0));
    expect(grantPublicRead.mock.calls).toEqual(
      publicRead ? [[{ route, id: "created" }]] : [],
    );
  },
);

it("honors a project default and resets it after editing", () => {
  const view = render(<AdminForm defaultPublicRead={false} />);
  const checkbox = screen.getByRole("checkbox", { name: label });
  expect(checkbox.getAttribute("aria-checked")).toBe("false");
  fireEvent.click(checkbox);
  view.rerender(<AdminForm id="record" />);
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.getByText("No creation context")).toBeTruthy();
  view.rerender(<AdminForm defaultPublicRead={false} />);
  expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe(
    "false",
  );
});

it("clears the outer create context when hydrating an existing nested record", async () => {
  jest.mocked(actions.findById).mockResolvedValue({ id: "record" });
  render(
    <RecordCreationProvider route={route}>
      <AdminForm data={{ id: "record" }} />
    </RecordCreationProvider>,
  );
  expect(await screen.findByText("No creation context")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Update" })).toBeTruthy();
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(actions.create).not.toHaveBeenCalled();
});
