/**
 * @jest-environment jsdom
 *
 * BDD Suite: Settings action for a consumer of the Admin V2 panel.
 * Given a panel with sidebar content and a caller-owned Settings view.
 * When the consumer enables the callback action or hides Settings entirely.
 * Then the callback opens the caller's view, and hiding Settings keeps the
 * sidebar content available without exposing an action.
 */
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { Component as Panel } from "@sps/shared-frontend-components/singlepage/admin-v2/panel";

function CallbackConsumer() {
  const [settingsOpens, setSettingsOpens] = useState(0);
  return (
    <>
      <Panel
        isServer={false}
        onOpenSettings={() => setSettingsOpens((count) => count + 1)}
      >
        <p>Page navigation</p>
      </Panel>
      {settingsOpens > 0 && (
        <section>
          <h1>Consumer settings</h1>
          <p role="status">Settings opened {settingsOpens} time(s)</p>
        </section>
      )}
    </>
  );
}

it("opens the consumer's settings through the callback action", () => {
  render(<CallbackConsumer />);
  expect(
    screen.queryByRole("heading", { name: "Consumer settings" }),
  ).toBeNull();
  expect(screen.queryByRole("link", { name: "Settings" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Settings" }));
  expect(
    screen.getByRole("heading", { name: "Consumer settings" }),
  ).toBeTruthy();
  expect(screen.getByRole("status").textContent).toBe(
    "Settings opened 1 time(s)",
  );
  expect(screen.getByText("Page navigation")).toBeTruthy();
});

it("leaves navigation available when the consumer hides Settings", () => {
  render(
    <Panel
      isServer={false}
      showSettingsButton={false}
      settingsHref="/admin/settings"
    >
      <p>Page navigation</p>
    </Panel>,
  );
  expect(screen.getByText("Page navigation")).toBeTruthy();
  expect(
    screen
      .getByRole("button", { name: "Toggle sidebar" })
      .getAttribute("aria-expanded"),
  ).toBe("true");
  expect(screen.queryByRole("button", { name: "Settings" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Settings" })).toBeNull();
});
