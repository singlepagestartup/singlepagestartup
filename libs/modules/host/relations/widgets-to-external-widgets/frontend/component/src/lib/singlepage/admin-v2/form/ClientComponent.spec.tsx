/** @jest-environment jsdom */
/**
 * BDD Suite: Host external widget links in Admin V2.
 * Given: a saved relation or a new placement.
 * When: an administrator selects a module or edits the placement.
 * Then: the SDK saves only an explicit target and preserves untouched links.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { queryClient } from "@sps/shared-frontend-client-api";
import { EditorContext } from "@sps/shared-frontend-components/singlepage/admin-v2/form/editor";
import { Component as WidgetsToExternalWidgets } from "@sps/host/relations/widgets-to-external-widgets/frontend/component";
import type { IModel } from "@sps/host/relations/widgets-to-external-widgets/sdk/model";

jest.mock("client-only", () => ({}));
jest.mock("server-only", () => ({}));
jest.mock("@paralleldrive/cuid2", () => ({ createId: () => "widget-link" }));
jest.mock("@sps/shared-utils", () => ({
  ...jest.requireActual("@sps/shared-utils"),
  NEXT_PUBLIC_API_SERVICE_URL: "https://client.test",
  API_SERVICE_URL: "https://server.test",
}));
jest.mock("@sps/shared-frontend-server-api", () => ({ factory: () => ({}) }));
jest.mock("../../variants", () => {
  // Load the real form, selectors and SDKs without unrelated public views.
  for (const name of [
    "host",
    "analytic",
    "billing",
    "blog",
    "crm",
    "ecommerce",
    "file-storage",
    "notification",
    "rbac",
    "social",
    "startup",
    "website-builder",
  ]) {
    const path = `@sps/${name}/models/widget/frontend/component/src/lib/singlepage`;
    jest.doMock(`${path}/variants`, () => ({
      variants: {
        "admin-v2-select-input": jest.requireActual(
          `${path}/admin-v2/select-input`,
        ).Component,
      },
    }));
  }
  return {
    variants: { "admin-v2-form": jest.requireActual("./index").Component },
  };
});

const link: IModel = {
  id: "c539e3cd-91d2-48df-b0a2-0531308b642a",
  widgetId: "27b83e9e-cc1e-427a-a91a-40650d978fa3",
  externalModule: "website-builder",
  externalWidgetId: "92d0c955-f6bb-468b-aa2c-4a2d02423cd6",
  variant: "default",
  orderIndex: 2,
  className: "",
  createdAt: new Date(),
  updatedAt: new Date(),
};
const widgetIds: Record<string, string> = {
  host: link.widgetId,
  "website-builder": link.externalWidgetId,
  notification: "01efed8b-c072-4f75-b9a2-ce9f9869a98a",
};
const relationPath = `/api/host/widgets-to-external-widgets/${link.id}`;
const writes = jest.fn();
const onSaved = jest.fn();
const reads: string[] = [];
let savedLink: IModel;

beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView = jest.fn();
});

beforeEach(() => {
  savedLink = link;
  reads.length = 0;
  jest.clearAllMocks();
  jest.spyOn(global, "fetch").mockImplementation(async (input, options) => {
    const url = new URL(String(input));
    const { pathname } = url;
    let data: unknown;
    if (options?.method && options.method !== "GET") {
      const body = JSON.parse(String((options.body as FormData).get("data")));
      writes(options.method, url.origin + pathname, body);
      data = { ...savedLink, ...body };
    } else {
      reads.push(pathname);
      if (pathname === relationPath) {
        data = savedLink;
      } else {
        const [, , name, , id] = pathname.split("/");
        const widget = {
          id: widgetIds[name],
          adminTitle: `${name} target`,
        };
        data = id ? widget : [widget];
      }
    }
    return new Response(JSON.stringify({ data }), {
      headers: { "Content-Type": "application/json" },
    });
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  queryClient.clear();
});

function openModules() {
  fireEvent.keyDown(screen.getByRole("combobox", { name: "External module" }), {
    key: "ArrowDown",
  });
}

function save() {
  fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
}

it("requires a fresh widget before the page editor can save a changed module", async () => {
  render(
    <EditorContext.Provider
      value={{
        id: link.id,
        module: "host",
        name: "widgets-to-external-widgets",
        kind: "relation",
        language: "en",
        consequence: "Remove this placement.",
        onSaved,
        onDeleted: jest.fn(),
      }}
    >
      <WidgetsToExternalWidgets
        language="en"
        isServer={false}
        variant="admin-v2-form"
        data={link}
      />
    </EditorContext.Provider>,
  );
  await screen.findByText(/website-builder target/);
  openModules();
  expect(screen.queryByRole("option", { name: "agent" })).toBeNull();
  expect(screen.queryByRole("option", { name: "broadcast" })).toBeNull();
  fireEvent.click(screen.getByRole("option", { name: "notification" }));
  const target = await screen.findByText(/notification target/);
  expect(reads).not.toContain(
    `/api/notification/widgets/${link.externalWidgetId}`,
  );
  save();
  const error = await screen.findByText("Select a widget from this module.");
  expect(writes).not.toHaveBeenCalled();
  expect(onSaved).not.toHaveBeenCalled();
  fireEvent.click(target);
  await waitFor(() => expect(error.isConnected).toBe(false));
  save();
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(writes).toHaveBeenCalledTimes(1);
  expect(writes).toHaveBeenCalledWith(
    "PATCH",
    `https://client.test${relationPath}`,
    expect.objectContaining({
      widgetId: link.widgetId,
      externalModule: "notification",
      externalWidgetId: widgetIds.notification,
    }),
  );
});

it.each(["website-builder", "agent"])(
  "preserves the saved %s target when only the placement order changes",
  async (externalModule) => {
    savedLink = { ...link, externalModule };
    render(
      <WidgetsToExternalWidgets
        language="en"
        isServer={false}
        variant="admin-v2-form"
        data={savedLink}
      />,
    );
    const order = await screen.findByRole("spinbutton", {
      name: "Order index",
    });
    if (externalModule === "website-builder") {
      openModules();
      fireEvent.click(screen.getByRole("option", { name: externalModule }));
    } else {
      expect(screen.getByDisplayValue(link.externalWidgetId)).toHaveProperty(
        "disabled",
        true,
      );
    }
    fireEvent.change(order, { target: { value: "7" } });
    save();
    await waitFor(() =>
      expect(writes).toHaveBeenCalledWith(
        "PATCH",
        `https://client.test${relationPath}`,
        expect.objectContaining({
          orderIndex: 7,
          externalModule,
          externalWidgetId: link.externalWidgetId,
        }),
      ),
    );
  },
);

it("prevents creating a placement without a target", async () => {
  render(
    <WidgetsToExternalWidgets
      language="en"
      isServer={false}
      variant="admin-v2-form"
    />,
  );
  fireEvent.click(await screen.findByText(/host target/));
  await screen.findByText(/website-builder target/);
  fireEvent.click(screen.getByRole("button", { name: "Create" }));
  await screen.findByText("Select a widget from this module.");
  expect(writes).not.toHaveBeenCalled();
});

it("rejects a new link prefilled from an unsupported widget’s Relations tab", () => {
  render(
    <WidgetsToExternalWidgets
      language="en"
      isServer={false}
      variant="admin-v2-form"
      data={
        {
          externalModule: "agent",
          externalWidgetId: link.externalWidgetId,
        } as IModel
      }
    />,
  );
  expect(screen.getByRole("alert").textContent).toContain(
    "Host cannot display widgets from agent.",
  );
  expect(screen.queryByRole("button", { name: "Create" })).toBeNull();
});
