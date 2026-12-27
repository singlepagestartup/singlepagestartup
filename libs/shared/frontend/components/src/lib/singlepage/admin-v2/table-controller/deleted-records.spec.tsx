/**
 * @jest-environment jsdom
 *
 * BDD Suite: deleted Admin V2 records
 * Given an operator with explicit record permissions
 * When they open the deleted collection and act on a single record
 * Then queries stay scoped, destructive actions require confirmation and the session controls access.
 */
import { act } from "react";
import { Component as Controller } from "./ClientComponent";
import { Component as Table } from "../table/client";
import { Component as Hydrate } from "../table-row/client";
import { Component as Row } from "../table-row/ClientComponent";
import { AdminRecordAccess, type IAdminPermissionProps } from "./Access";
import { useTableContext } from "./Context";
import {
  cleanupHarness,
  createDomHarness,
  enableReactActEnvironment,
  renderInHarness,
  type TDomHarness,
} from "../test-utils/dom-harness";

jest.mock(
  "@sps/shared-ui-shadcn",
  () => jest.requireActual("../test-utils/shadcn-mocks").adminV2ShadcnMocks,
);

let harness: TDomHarness;
beforeEach(() => {
  enableReactActEnvironment();
  window.history.replaceState(null, "", "/?language=en");
  harness = createDomHarness();
});
afterEach(() => cleanupHarness(harness));

const route = "/api/blog/articles";
const deletedAt = "2026-03-08T10:42:00.000Z";
const hidden = {
  id: "old",
  adminTitle: "Old story",
  deletedAt,
  privateDigest: "never render this",
};
const current = { id: "new", adminTitle: "Current story", deletedAt: null };
const filters = {
  and: [{ column: "authorId", method: "eq", value: "parent" }],
};

function Permission({
  subjectId,
  method,
  route: path,
  children,
}: IAdminPermissionProps) {
  const read =
    method === "GET" &&
    (path === route + "/trash" ||
      (subjectId !== "list-only" && path === route + "/trash/count") ||
      path === route + "/trash/old");
  const restore = method === "POST" && path === route + "/trash/old/restore";
  const destroy = method === "DELETE" && path === route + "/trash/old";
  return children(
    subjectId !== "guest" &&
      (read || restore || (subjectId === "owner" && destroy)),
  );
}

function CurrentState() {
  const state = useTableContext();
  return (
    <button
      type="button"
      onClick={() =>
        state?.setState((prev) => ({
          ...prev,
          search: "story",
          debouncedSearch: "story",
          selectedField: "slug",
          offset: 100,
          selectedRowIds: ["new"],
        }))
      }
    >
      {state?.offset}/{state?.selectedRowIds.length}
    </button>
  );
}

function fixture() {
  const restore = jest.fn().mockResolvedValue(current);
  const destroy = jest
    .fn()
    .mockResolvedValue({ id: hidden.id, destroyed: true });
  const remove = jest.fn();
  const records = [current, hidden];
  const api = {
    route,
    find: jest.fn(() => ({ data: records, isLoading: false })),
    count: jest.fn((input) => ({ data: input.params?.deleted ? 1 : 120 })),
    findById: jest.fn(({ id }) => ({
      data: id === hidden.id ? hidden : current,
      isLoading: false,
    })),
    delete: () => ({ mutateAsync: remove }),
    restore: () => ({ mutateAsync: restore }),
    destroy: () => ({ mutateAsync: destroy }),
  };
  const form = () => null;
  const props = {
    language: "en",
    isServer: false as const,
    module: "blog",
    name: "article",
  };
  function Rows({ data }: { data: Array<{ id?: string }> }) {
    return (
      <>
        {data.map(
          ({ id }) =>
            id && (
              <Hydrate
                key={id}
                {...props}
                variant="admin-v2-table-row"
                api={api as never}
                data={{ id }}
                Component={({ data }: any) => (
                  <Row
                    {...props}
                    data={data}
                    variant="admin-v2-table-row"
                    adminForm={form}
                    onDelete={remove}
                  />
                )}
              />
            ),
        )}
      </>
    );
  }
  function show(subjectId: string) {
    renderInHarness(
      harness,
      <AdminRecordAccess.Provider value={{ subjectId, Check: Permission }}>
        <Controller {...props} adminForm={form} records={api}>
          <CurrentState />
          <Table
            {...props}
            variant="admin-v2-table"
            api={api as never}
            apiProps={{ params: { filters } }}
            Component={Rows}
          />
        </Controller>
      </AdminRecordAccess.Provider>,
    );
  }
  return { api, show, restore, destroy, remove };
}

const button = (text: string) =>
  Array.from(harness.container.querySelectorAll("button"))
    .filter((node) => node.textContent === text)
    .at(-1);
function toggle() {
  const checkbox = harness.container.querySelector<HTMLInputElement>(
    "label input[type=checkbox]",
  );
  act(() => checkbox!.click());
}

it("preserves the parent filter and search but resets page and selection, including after switching principal", () => {
  const { api, show } = fixture();
  show("owner");
  expect(harness.container.textContent).not.toContain(hidden.adminTitle);
  act(() => button("0/0")!.click());
  toggle();
  expect(window.location.search).toBe("?language=en&deleted=only");
  expect(button("0/0")).toBeTruthy();
  expect(button("Add new")).toBeFalsy();
  expect(button("Edit")).toBeFalsy();
  expect(
    harness.container.querySelector('[aria-label="Select visible rows"]'),
  ).toBeNull();
  const expected = {
    filters: {
      and: [
        ...filters.and,
        { column: "slug", method: "ilike", value: "story" },
      ],
    },
    deleted: "only",
  };
  expect(api.find).toHaveBeenLastCalledWith(
    expect.objectContaining({ params: { ...expected, offset: 0, limit: 100 } }),
  );
  expect(api.count).toHaveBeenLastCalledWith(
    expect.objectContaining({ params: expected }),
  );
  expect(api.findById).toHaveBeenCalledWith({
    id: hidden.id,
    params: { deleted: "only" },
  });
  expect(harness.container.textContent).toContain(hidden.adminTitle);
  show("editor");
  expect(button("Restore")).toBeTruthy();
  expect(button("Delete permanently")).toBeFalsy();
  show("guest");
  expect(button("Restore")).toBeFalsy();
  expect(harness.container.textContent).not.toContain(hidden.adminTitle);
  expect(harness.container.textContent).not.toContain("Deleted");
});

it("keeps the active list usable when the operator cannot count archived rows", () => {
  const { show } = fixture();
  show("list-only");
  expect(
    harness.container.querySelector("label input[type=checkbox]"),
  ).toBeNull();
  expect(harness.container.textContent).toContain(current.adminTitle);
  expect(harness.container.textContent).not.toContain(hidden.adminTitle);
});

it("opens a safe read-only card and sends only a confirmed permanent action with its version", async () => {
  const { show, destroy, remove } = fixture();
  show("owner");
  toggle();
  act(() =>
    harness.container
      .querySelector<HTMLButtonElement>('[aria-label="View details"]')!
      .click(),
  );
  expect(harness.container.textContent).toContain("adminTitle");
  expect(harness.container.textContent).not.toContain("never render this");
  act(() => button("Delete permanently")!.click());
  expect(harness.container.textContent).toContain("this installation only");
  expect(destroy).not.toHaveBeenCalled();
  act(() => button("Cancel")!.click());
  expect(destroy).not.toHaveBeenCalled();
  act(() => button("Delete permanently")!.click());
  await act(async () => {
    button("Delete permanently")!.click();
  });
  expect(destroy).toHaveBeenCalledWith({
    id: hidden.id,
    deletedAt,
    confirm: true,
  });
  expect(remove).not.toHaveBeenCalled();
});

it("keeps a failed restore on the row so the operator can retry", async () => {
  const { show, restore } = fixture();
  restore.mockRejectedValueOnce(new Error("conflict"));
  show("editor");
  toggle();
  act(() => button("Restore")!.click());
  await act(async () => {
    button("Restore")!.click();
  });
  expect(restore).toHaveBeenCalledWith({ id: hidden.id, deletedAt });
  expect(harness.container.querySelector('[role="alert"]')).toBeTruthy();
  await act(async () => {
    button("Restore")!.click();
  });
  expect(restore).toHaveBeenCalledTimes(2);
  expect(harness.container.querySelector('[role="alert"]')).toBeNull();
  toggle();
  expect(window.location.search).toBe("?language=en");
});
