/**
 * BDD Suite: настройки и доступ к личному аккаунту (#240).
 * Given: посетитель зарегистрировался в магазине и подтвердил почту.
 * When: он меняет настройки аккаунта или выходит из него.
 * Then: новый вход подтверждает сохранённые изменения, а выход закрывает личные данные.
 */
import { test } from "bun:test";
import { browserVisitors } from "./visitors.mjs";
import { changePassword } from "./change-password.mjs";
import { signOut } from "./sign-out.mjs";
import { profileAvatar } from "./profile-avatar.mjs";
import { switchAccount } from "./switch-account.mjs";

const visitors = browserVisitors();

test(
  "account.sign-out · После выхода настройки и прежний доступ к личным данным закрыты",
  () => signOut(visitors),
  300000,
);

test(
  "account.change-password · После сохранения в прежний аккаунт пускает только новый пароль",
  () => changePassword(visitors),
  300000,
);

test(
  "profile.avatar · Владелец видит выбранный аватар после обновления страницы и нового входа",
  () => profileAvatar(visitors),
  300000,
);

test(
  "profile.switch-account · В одной вкладке каждому покупателю видны только его профиль и покупки",
  () => switchAccount(visitors),
  420000,
);
