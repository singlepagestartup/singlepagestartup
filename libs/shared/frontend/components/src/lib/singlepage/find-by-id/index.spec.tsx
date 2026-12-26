/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import type { factory } from "@sps/shared-frontend-client-api";
import { Component as Client } from "./client";
import { Component as Server } from "./server";
import { Component } from "./index";
import type { IClientReaderProps, IServerReaderProps } from "./interface";

jest.mock("client-only", () => ({}));
jest.mock("server-only", () => ({}));
jest.mock("@sps/ui-adapter", () => ({
  ErrorBoundary: ({ children }: { children: ReactNode }) => children,
}));

interface IRecord {
  id: string;
}

const input = { id: "channel-1", language: "en", variant: "find-by-id" };

it("loads from the client SDK and retains the rendered record while it refetches", () => {
  const record = { id: input.id };
  type TResponse = ReturnType<ReturnType<typeof factory<IRecord>>["findById"]>;
  const loading = { data: undefined, isLoading: true, isFetching: true };
  const findById = jest.fn(() => loading as TResponse);
  const set = jest.fn();
  const children = ({ data }: { data: IRecord | undefined }) => (
    <p>{data?.id}</p>
  );
  const props = {
    ...input,
    isServer: false,
    api: { findById },
    set,
    skeleton: <p role="status">Loading</p>,
    children,
  };
  const view = render(<Client {...props} />);

  expect(findById).toHaveBeenCalledTimes(1);
  expect(findById).toHaveBeenCalledWith({ id: input.id });
  expect(screen.getByRole("status")).toBeTruthy();

  findById.mockReturnValue({
    data: record,
    isLoading: false,
    isFetching: false,
  } as TResponse);
  view.rerender(<Client {...props} />);
  const loaded = screen.getByText(record.id);
  expect(set).toHaveBeenLastCalledWith(record);

  findById.mockReturnValue({
    data: record,
    isLoading: false,
    isFetching: true,
  } as TResponse);
  view.rerender(<Client {...props} />);
  expect(screen.getByText(record.id)).toBe(loaded);
  expect(screen.queryByRole("status")).toBeNull();
  expect(set.mock.calls).toEqual([[undefined], [record]]);
});

it("loads from the server SDK once and calls the render callback with the record", async () => {
  const data = { id: input.id };
  const findById = jest.fn(async () => data);
  const children = jest.fn(() => <p>Server result</p>);

  const result = await Server({
    ...input,
    isServer: true,
    api: { findById },
    children,
  });
  render(result);

  expect(findById).toHaveBeenCalledTimes(1);
  expect(findById).toHaveBeenCalledWith({ id: input.id });
  expect(children).toHaveBeenCalledWith({ data });
  expect(screen.getByText("Server result")).toBeTruthy();
});

it("mounts the selected reader inside one Provider and keeps the setter in the client path", () => {
  const Client = jest.fn((_props: IClientReaderProps<IRecord>) => (
    <p>Client</p>
  ));
  const Server = jest.fn((_props: IServerReaderProps<IRecord>) => (
    <p>Server</p>
  ));
  const Provider = jest.fn(({ children }: { children: ReactNode }) => children);
  const set = jest.fn();
  const props = { ...input, Client, Server, Provider, set };
  const view = render(<Component {...props} isServer />);

  expect(screen.getByText("Server")).toBeTruthy();
  expect(Provider).toHaveBeenCalledTimes(1);
  expect(Server.mock.calls[0][0]).toEqual({
    id: input.id,
    language: "en",
    isServer: true,
  });
  expect(Client).not.toHaveBeenCalled();

  view.rerender(<Component {...props} isServer={false} />);
  expect(screen.getByText("Client")).toBeTruthy();
  expect(Client.mock.calls[0][0]).toEqual({
    id: input.id,
    language: "en",
    isServer: false,
    set,
  });
});

it.each([true, false])(
  "does not mount an SDK reader without a record id (isServer=%s)",
  (isServer) => {
    const Client = jest.fn(() => <p>Client</p>);
    const Server = jest.fn(() => <p>Server</p>);
    const Provider = jest.fn(
      ({ children }: { children: ReactNode }) => children,
    );
    const { container } = render(
      <Component
        {...input}
        id=""
        isServer={isServer}
        Client={Client}
        Server={Server}
        Provider={Provider}
      />,
    );
    expect(container.textContent).toBe("");
    expect(Client).not.toHaveBeenCalled();
    expect(Server).not.toHaveBeenCalled();
    expect(Provider).not.toHaveBeenCalled();
  },
);
