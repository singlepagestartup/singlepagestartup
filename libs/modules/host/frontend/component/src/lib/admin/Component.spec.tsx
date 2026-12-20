/** @jest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import { AdminComponent } from "@sps/host/frontend/component";
import { Component as ClientComponent } from "./ClientComponent";

jest.mock("./ClientComponent", () => ({ Component: jest.fn() }));
jest.mock("../admin-v2/overview", () => ({ Component: () => null }));
jest.mock("../admin-v2/sidebar-module-item", () => ({ Component: () => null }));
jest.mock("./widget/Component", () => ({ Component: () => <p>Widgets</p> }));
jest.mock("./page/Component", () => ({ Component: () => <p>Page records</p> }));
jest.mock("./layout/Component", () => ({ Component: () => <p>Layouts</p> }));
jest.mock("./metadata/Component", () => ({ Component: () => <p>Metadata</p> }));

const client = jest.mocked(ClientComponent);

afterEach(() => client.mockReset());

it("passes only serializable module props when Admin is composed on the server", () => {
  client.mockImplementation(() => <p>Admin client</p>);

  render(<AdminComponent language="en" variant="default" isServer />);

  expect(screen.getByText("Admin client")).toBeTruthy();
  expect(client.mock.calls[0]?.[0]).toStrictEqual({
    language: "en",
    variant: "default",
    isServer: true,
    className: undefined,
  });
});

it("resolves and opens a model from the client module admin", () => {
  const { Component: AdminClient } =
    jest.requireActual<typeof import("./ClientComponent")>("./ClientComponent");
  client.mockImplementation(AdminClient);

  render(<AdminComponent language="en" variant="default" isServer />);

  expect(screen.queryByText("Page records")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "page" }));
  expect(screen.getByText("Page records")).toBeTruthy();
});
