import { afterEach, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Component as Widget } from "../../index";
import { Component as Subject } from "../../../subject";
import { AccountProvider } from "../../../subject/singlepage/me/account/Account";
import { studioAccount } from "../../../subject/singlepage/me/account/fixture";
const originalWindow = globalThis.window;
afterEach(() => {
  if (originalWindow) globalThis.window = originalWindow;
  else Reflect.deleteProperty(globalThis, "window");
});

test("profile settings retain the requested profile and refuse an unavailable ID", () => {
  const profile = {
    id: "maker",
    title: "Sam",
    subtitle: "Maker",
    description: "Мастерская керамики",
    slug: "sam",
  };
  const html = renderToStaticMarkup(
    <AccountProvider account={studioAccount}>
      <Subject
        variant="me-social-module-profile-id-settings"
        profileId="maker"
        profile={profile}
      />
    </AccountProvider>,
  );
  expect(html).toContain('data-profile-id="maker"');
  expect(html).toContain('value="Sam"');
  expect(html).not.toContain('value="Alex"');
  const unavailable = renderToStaticMarkup(
    <AccountProvider account={studioAccount}>
      <Subject
        variant="me-social-module-profile-id-settings"
        profileId="missing"
      />
    </AccountProvider>,
  );
  expect(unavailable).toContain("Профиль недоступен в этом примере.");
  expect(unavailable).not.toContain("Save profile");
});

test("website settings expose the current-user profile, methods and data controls", () => {
  const html = renderToStaticMarkup(
    <AccountProvider account={studioAccount}>
      <Widget variant="subject-me-profile-settings" />
    </AccountProvider>,
  );
  expect(html).toContain(
    'data-ds-block="rbac.widget.subject-me-profile-settings"',
  );
  expect(html).toContain('data-profile-id="current-user"');
  expect(html).toContain('value="Alex"');
  expect(html).toContain('value="alex"');
  expect(html).toContain("singlepagestartup-account-mascot-square.png");
  expect(html).not.toContain("images.unsplash.com");
  expect(html).toContain("Выбрать изображение");
  expect(html).not.toContain("Изменить почту");
  expect(html).not.toContain("Материалы и удаление");
  const section = (initialSection: "sign-in" | "data") =>
    renderToStaticMarkup(
      <AccountProvider account={studioAccount}>
        <Widget
          variant="subject-me-profile-settings"
          initialSection={initialSection}
        />
      </AccountProvider>,
    );
  const methods = section("sign-in");
  expect(methods).toContain("Изменить почту");
  expect(methods).toContain("Изменить пароль");
  expect(methods).toContain("Добавить способ входа");
  expect(methods).not.toContain('name="current-password"');
  const privacy = section("data");
  expect(privacy).toContain("Материалы и удаление");
  expect(privacy).toContain("Перед отправкой файла");
  expect(privacy).not.toContain("<details");
  expect(privacy).not.toContain("Удалить аккаунт");
  expect(html).not.toContain("Change avatar");
});

test("profile fields come from the supplied example even with browser storage", () => {
  let reads = 0;
  globalThis.window = {
    localStorage: {
      getItem: () => {
        reads++;
        return "stale user";
      },
    },
  } as unknown as Window & typeof globalThis;
  const html = renderToStaticMarkup(
    <AccountProvider
      account={studioAccount}
      user={{
        name: "Alex",
        email: "alex@example.com",
        avatar: studioAccount.profile.avatar!,
        role: "Maker",
        slug: "alex-maker",
        description: "Мастерская керамики",
      }}
    >
      <Widget variant="subject-me-profile-settings" />
    </AccountProvider>,
  );
  expect(html).toContain('value="alex-maker"');
  expect(html).toContain("Мастерская керамики");
  expect(reads).toBe(0);
});
