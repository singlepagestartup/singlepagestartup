/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { createElement } from "react";
jest.mock("client-only", () => ({}), { virtual: true });
jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@sps/ui-adapter", () => ({
  ErrorBoundary: ({ children }: any) => children,
}));
import { Component } from "./index";
import { Component as Find } from "../find";
import { Component as AdminForm } from "../admin/form";
import { Component as AdminV2Form } from "../admin-v2/form";
import { Component as AdminTableRow } from "../admin/table-row";
import { Component as AdminV2TableRow } from "../admin-v2/table-row";

const bindings = {
  Provider: jest.fn(() => null),
  clientApi: { findById: jest.fn(), find: jest.fn() },
  serverApi: { findById: jest.fn(), find: jest.fn() },
};

it("renders the explicitly selected view even when the loaded record has variant hidden", () => {
  const view = jest.fn((props: any) => <div>{props.data.title}</div>);
  render(
    createElement(Component as any, {
      ...bindings,
      Component: view,
      isServer: false,
      variant: "default",
      dataSource: "props",
      data: { id: "one", variant: "hidden", title: "Selected view" },
    }),
  );
  expect(screen.getByText("Selected view")).toBeTruthy();
});

it("passes every supplied record to the collection renderer regardless of variant", () => {
  const data = [
    { id: "one", variant: "hidden" },
    { id: "two", variant: "default" },
  ];
  const children = jest.fn(() => null);
  render(
    createElement(Find as any, {
      ...bindings,
      isServer: false,
      variant: "find",
      dataSource: "props",
      data,
      children,
    }),
  );
  expect(children).toHaveBeenCalledWith({ data });
});

it.each([true, false])(
  "renders current parent query results with no second request/Provider (isServer=%s)",
  (isServer) => {
    const view = jest.fn((props: any) => <div>{props.data.title}</div>);
    const props = {
      ...bindings,
      Component: view,
      language: "fr-CA",
      isServer,
      variant: "test",
      dataSource: "props" as const,
      data: { id: "source", title: "Before" },
      api: bindings.serverApi,
      Skeleton: <span>Loading</span>,
    };
    const { rerender } = render(createElement(Component as any, props));
    expect(screen.getByText("Before")).toBeTruthy();
    rerender(
      createElement(Component as any, {
        ...props,
        data: { id: "source", title: "After parent refetch" },
      }),
    );
    expect(screen.getByText("After parent refetch")).toBeTruthy();
    const passed = view.mock.calls.at(-1)![0];
    expect(passed.language).toBe("fr-CA");
    for (const key of [
      "api",
      "clientApi",
      "serverApi",
      "Provider",
      "Component",
      "Skeleton",
    ])
      expect(passed).not.toHaveProperty(key);
    expect(bindings.Provider).not.toHaveBeenCalled();
    expect(bindings.clientApi.findById).not.toHaveBeenCalled();
    expect(bindings.serverApi.findById).not.toHaveBeenCalled();
  },
);

it("renders collection changes from its parent without freezing initial results", () => {
  const children = jest.fn(({ data }: any) => (
    <div>{data.map((item: any) => item.title).join(",")}</div>
  ));
  const props = {
    ...bindings,
    variant: "find",
    isServer: false,
    dataSource: "props" as const,
    data: [{ id: "one", title: "Before" }],
    children,
  };
  const { rerender } = render(createElement(Find as any, props));
  expect(screen.getByText("Before")).toBeTruthy();
  rerender(
    createElement(Find as any, {
      ...props,
      data: [{ id: "two", title: "After" }],
    }),
  );
  expect(screen.getByText("After")).toBeTruthy();
  expect(children.mock.calls.at(-1)![0]).toEqual({
    data: [{ id: "two", title: "After" }],
  });
  expect(bindings.clientApi.find).not.toHaveBeenCalled();
});

it("uses the supplied Skeleton node while the client SDK query is pending", () => {
  const read = jest.fn(() => ({
    isLoading: true,
    data: undefined as { id: string; title: string } | undefined,
  }));
  const view = jest.fn(
    (props: { data: { id: string; title: string }; language: string }) => (
      <div lang={props.language}>{props.data.title}</div>
    ),
  );
  const props = {
    ...bindings,
    Provider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    clientApi: { findById: read },
    Component: view,
    isServer: false,
    language: "de",
    variant: "test",
    data: { id: "record", title: "Snapshot" },
    Skeleton: <div role="status">Record skeleton</div>,
  };
  const { rerender } = render(createElement(Component as any, props));
  expect(screen.getByRole("status").textContent).toBe("Record skeleton");
  expect(screen.queryByText("Snapshot")).toBeNull();
  read.mockReturnValue({
    isLoading: false,
    data: { id: "record", title: "Loaded" },
  });
  rerender(createElement(Component as any, props));
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.getByText("Loaded").lang).toBe("de");
  for (const key of [
    "api",
    "clientApi",
    "serverApi",
    "Provider",
    "Component",
    "Skeleton",
  ])
    expect(view.mock.calls.at(-1)?.[0]).not.toHaveProperty(key);
});

it("strips all reader bindings after the server SDK read", async () => {
  const { Component: ServerReader } = await import("./server");
  const data = { id: "record", variant: "hidden", title: "Loaded" };
  const element = await ServerReader({
    ...bindings,
    api: { findById: jest.fn().mockResolvedValue(data) },
    Component: () => null,
    Skeleton: () => null,
    isServer: true,
    language: "uk",
    variant: "test",
    data: { id: "record" },
  } as any);
  expect(element!.props.data).toBe(data);
  expect(element!.props.language).toBe("uk");
  for (const key of [
    "api",
    "clientApi",
    "serverApi",
    "Provider",
    "Component",
    "Skeleton",
  ])
    expect(element!.props).not.toHaveProperty(key);
});

it.each([undefined, { id: "article" }])(
  "preserves the page language in legacy server admin forms (%j)",
  async (data) => {
    const { Component: Form } = await import("../admin/form/server");
    const element = await Form({
      Component: () => null,
      api: { findById: jest.fn().mockResolvedValue(data) },
      isServer: true,
      language: "pt-BR",
      variant: "admin-form",
      data,
    } as any);
    expect(element.props.language).toBe("pt-BR");
  },
);

it.each([
  ["admin-form", AdminForm],
  ["admin-v2-form", AdminV2Form],
  ["admin-table-row", AdminTableRow],
  ["admin-v2-table-row", AdminV2TableRow],
] as const)(
  "hydrates a %s in the client subtree without passing SDK bindings to the view",
  (variant, Reader) => {
    const data = { id: "record", title: "Hydrated record" };
    const findById = jest.fn(() => ({ data, isLoading: false }));
    const Provider = jest.fn(
      ({ children }: { children: React.ReactNode }) => children,
    );
    const child = jest.fn((props: any) => <p>{props.data.title}</p>);
    const relationForm = jest.fn();
    render(
      createElement(Reader as any, {
        ...bindings,
        Provider,
        clientApi: { findById },
        Component: child,
        language: "ru",
        variant,
        isServer: false,
        module: "test",
        name: "records",
        data: { id: "record" },
        adminForm: relationForm,
        Skeleton: <span>Loading</span>,
      }),
    );
    expect(screen.getByText(data.title)).toBeTruthy();
    expect(findById).toHaveBeenCalledWith({ id: "record" });
    expect(Provider).toHaveBeenCalledTimes(1);
    const publicProps = child.mock.calls.at(-1)?.[0];
    expect(publicProps).toMatchObject({
      variant,
      language: "ru",
      data,
      adminForm: relationForm,
    });
    for (const key of [
      "api",
      "clientApi",
      "serverApi",
      "Provider",
      "Component",
      "Skeleton",
    ])
      expect(publicProps).not.toHaveProperty(key);
  },
);
