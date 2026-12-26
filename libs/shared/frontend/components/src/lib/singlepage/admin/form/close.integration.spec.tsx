/**
 * @jest-environment jsdom
 *
 * BDD Suite: closing a record in either admin.
 * Given an administrator working in a dialog or a side sheet,
 * when they dismiss an edited record, then they can keep the draft or
 * discard it. Unchanged and successfully saved values need no confirmation.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { RecordCreationProvider } from "@sps/shared-frontend-client-api";
import { Component as LegacyTable } from "../table-controller/ClientComponent";
import { Component as Table } from "../../admin-v2/table-controller";
import {
  AdminRecordAccess,
  type IAdminPermissionProps,
} from "../../admin-v2/table-controller/Access";
import { Component as Row } from "../../admin-v2/table-row/Component";
import { Component as LegacyForm } from "./Component";
import { Component as Form } from "../../admin-v2/form/Component";

jest.mock("server-only", () => ({}));

function Item({ legacy = false, nested = false }) {
  const form = useForm({ defaultValues: { title: "Initial", body: "" } });
  const [status, setStatus] = useState<
    "idle" | "pending" | "error" | "success"
  >("idle");
  const Editor = legacy ? LegacyForm : Form;
  return (
    <Editor
      isServer={false}
      language="ru"
      module="test"
      name="item"
      variant={legacy ? "admin-form" : "admin-v2-form"}
      form={form}
      status={status}
      onSubmit={() => setStatus("pending")}
    >
      <input aria-label="Title" {...form.register("title")} />
      <button onClick={() => form.setValue("body", "<p>Body</p>")}>
        Edit body
      </button>
      {status === "pending" && (
        <>
          <button onClick={() => setStatus("success")}>Accept save</button>
          <button
            onClick={() => {
              const { body, title } = form.getValues();
              form.reset({ body, title });
              setStatus("success");
            }}
          >
            Reload saved fields
          </button>
          <button onClick={() => setStatus("error")}>Refuse save</button>
        </>
      )}
      {nested && <Items />}
    </Editor>
  );
}

function Items({ legacy = false, nested = false } = {}) {
  const List = legacy ? LegacyTable : Table;
  return (
    <List
      isServer={false}
      name="item"
      language="ru"
      adminForm={() => (
        <RecordCreationProvider route="/api/test/items">
          <Item legacy={legacy} nested={nested} />
        </RecordCreationProvider>
      )}
    >
      {null}
    </List>
  );
}

// Only the timing of the permission decision is controlled. No record request
// is needed to edit a draft or to observe the table's mode.
function showTable(initialAccess?: boolean) {
  let allowed = initialAccess;
  const access = {
    subjectId: "operator",
    Check: ({ children }: IAdminPermissionProps) => children(allowed),
  };
  const records = {
    route: "/api/test/items",
    count: jest.fn(),
    findById: jest.fn(),
    restore: jest.fn(),
    destroy: jest.fn(),
  };
  const table = () => (
    <AdminRecordAccess.Provider value={access}>
      <Table
        isServer={false}
        name="item"
        language="ru"
        records={records}
        adminForm={() => <Item />}
      >
        <Row
          module="test"
          name="item"
          variant="admin-v2-table-row"
          isServer={false}
          language="ru"
          data={{ id: "saved" }}
          adminForm={() => <Item />}
        />
      </Table>
    </AdminRecordAccess.Provider>
  );
  const { rerender } = render(table());
  return (next: boolean) => {
    allowed = next;
    rerender(table());
  };
}

function navigate(search: string) {
  window.history.replaceState(null, "", "/" + search);
  fireEvent(window, new PopStateEvent("popstate"));
}

afterEach(() => window.history.replaceState(null, "", "/"));

function pressEscape() {
  fireEvent.keyDown(document, { key: "Escape" });
}
function openItem() {
  fireEvent.click(screen.getByRole("button", { name: "Add new" }));
  return screen.getByRole<HTMLInputElement>("textbox", { name: "Title" });
}
function close() {
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
}
async function keepEditing() {
  fireEvent.click(
    await screen.findByRole("button", { name: "Продолжить редактирование" }),
  );
}

it("keeps a creation draft when permissions arrive and history stays in the active list", () => {
  const setAccess = showTable();
  fireEvent.change(openItem(), { target: { value: "Draft" } });
  setAccess(true);
  expect(screen.getByDisplayValue("Draft")).toBeTruthy();
  navigate("?tab=items");
  expect(screen.getByDisplayValue("Draft")).toBeTruthy();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

it.each(["Add new", "Edit"])(
  "confirms before history replaces the active list under %s",
  async (action) => {
    showTable(true);
    fireEvent.click(screen.getByRole("button", { name: action }));
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Draft" },
    });
    navigate("?tab=items&deleted=only");
    await keepEditing();
    expect(window.location.search).toBe("?tab=items");
    expect(screen.getByDisplayValue("Draft")).toBeTruthy();
    navigate("?tab=items&deleted=only");
    fireEvent.click(
      await screen.findByRole("button", { name: "Закрыть без сохранения" }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("восстановите");
    expect(window.location.search).toBe("?tab=items&deleted=only");
    navigate("?tab=items");
    expect(openItem().value).toBe("Initial");
  },
);

it.each([true, false])(
  "preserves a draft on cancel, then discards it explicitly (legacy=%s)",
  async (legacy) => {
    render(<Items legacy={legacy} />);
    const title = openItem();
    fireEvent.change(title, { target: { value: "Draft" } });
    pressEscape();
    await keepEditing();
    expect(title.value).toBe("Draft");
    close();
    fireEvent.click(
      await screen.findByRole("button", { name: "Закрыть без сохранения" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(openItem().value).toBe("Initial");
    pressEscape();
    expect(screen.queryByRole("dialog")).toBeNull();
  },
);

it("keeps a failed save and edits typed during a request, and accepts a successful save as the new initial state", async () => {
  render(<Items />);
  const title = openItem();
  fireEvent.click(screen.getByText("Edit body"));
  fireEvent.click(screen.getByRole("button", { name: "Create" }));
  fireEvent.click(await screen.findByText("Refuse save"));
  close();
  await keepEditing();
  fireEvent.click(screen.getByRole("button", { name: "Create" }));
  await screen.findByText("Accept save");
  fireEvent.change(title, { target: { value: "Newer" } });
  fireEvent.click(screen.getByText("Accept save"));
  pressEscape();
  await keepEditing();
  fireEvent.change(title, { target: { value: "Initial" } });
  close();
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("keeps nested records independent and detects an unsaved public access choice", async () => {
  render(<Items nested />);
  const parent = openItem();
  fireEvent.change(parent, { target: { value: "Parent" } });
  openItem();
  pressEscape();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(screen.getByLabelText("Title")).toBe(parent);
  fireEvent.change(parent, { target: { value: "Initial" } });
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Создать публичное GET-разрешение" }),
  );
  pressEscape();
  await keepEditing();
  expect(parent.value).toBe("Initial");
});

it("closes without warning when the server returns saved fields in another order", async () => {
  render(<Items />);
  fireEvent.change(openItem(), { target: { value: "Saved" } });
  fireEvent.click(screen.getByRole("button", { name: "Create" }));
  fireEvent.click(await screen.findByText("Reload saved fields"));
  pressEscape();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(screen.queryByRole("dialog")).toBeNull();
});
