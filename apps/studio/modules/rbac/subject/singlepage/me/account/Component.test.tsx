import { afterEach, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Subject } from "../../../index";
import { AccountProvider, useStudioAccount } from "./Account";
import { studioAccount } from "./fixture";
const originalWindow = globalThis.window;
afterEach(() => {
  if (originalWindow) globalThis.window = originalWindow;
  else Reflect.deleteProperty(globalThis, "window");
});

test("the signed-in account shows its name and avatar", () => {
  const html = renderToStaticMarkup(
    <AccountProvider account={studioAccount}>
      <Subject variant="me-account" />
    </AccountProvider>,
  );
  expect(html).toContain('data-ds-block="social.profile.account-menu"');
  expect(html).toContain('data-profile-id="current-user"');
  expect(html).toContain("Alex");
  expect(html).not.toContain("Upload avatar");
  expect(html).toContain("singlepagestartup-account-mascot-square.png");
});

test("guest headers show the sign-in control with the website destination", () => {
  const html = renderToStaticMarkup(
    <Subject variant="me-account" signedIn={false} />,
  );
  expect(html).toContain('data-ds-block="rbac.subject.me-account"');
  expect(html).toContain("Войти");
  expect(html).not.toContain("Admin Panel");
  expect(html).toContain("rbac-module-subject-me-authentication-select-method");
});

test("browser session data cannot override explicit story props", () => {
  let storageReads = 0;
  let storageWrites = 0;
  globalThis.window = {
    localStorage: {
      getItem: () => {
        storageReads++;
        return JSON.stringify({
          email: "other@example.com",
          name: "Other account",
        });
      },
      setItem: () => {
        storageWrites++;
      },
      removeItem: () => {
        storageWrites++;
      },
    },
  } as unknown as Window & typeof globalThis;
  const member = renderToStaticMarkup(
    <AccountProvider account={studioAccount} signedIn>
      <Subject variant="me-account" />
    </AccountProvider>,
  );
  const guest = renderToStaticMarkup(
    <AccountProvider account={studioAccount} signedIn={false}>
      <Subject variant="me-account" />
    </AccountProvider>,
  );
  expect(member).toContain("Alex");
  expect(member).not.toContain("Other account");
  expect(guest).toContain("Войти");
  expect(guest).not.toContain('data-ds-block="social.profile.account-menu"');
  expect(storageReads).toBe(0);
  expect(storageWrites).toBe(0);
});

test("account actions emit supplied callbacks without changing presentation data", () => {
  let view: ReturnType<typeof useStudioAccount> | undefined;
  const events: unknown[] = [];
  function Capture() {
    view = useStudioAccount();
    return null;
  }
  renderToStaticMarkup(
    <AccountProvider
      account={studioAccount}
      signedIn
      onSignIn={(email) => events.push(email)}
      onSignOut={() => events.push("sign-out")}
      onProfileChange={(updates) => events.push(updates)}
      onEmailChange={(email) => events.push(email)}
    >
      <Capture />
    </AccountProvider>,
  );
  view!.signIn("example@example.com");
  view!.signOut();
  view!.updateProfile({ name: "Edited name" });
  view!.updateEmail("edited@example.com");
  expect(events).toEqual([
    "example@example.com",
    "sign-out",
    { name: "Edited name" },
    "edited@example.com",
  ]);
  expect(view!.account).toBe(studioAccount);
  expect(view!.signedIn).toBe(true);
});
