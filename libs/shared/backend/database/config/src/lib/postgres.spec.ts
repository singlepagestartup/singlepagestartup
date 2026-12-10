import postgres from "postgres";
import {
  getPostgresClient,
  getPostgresNotificationBus,
  resetPostgresClient,
} from "./postgres";

jest.mock("postgres", () => ({ __esModule: true, default: jest.fn() }));
jest.mock("@sps/shared-utils", () => ({
  DATABASE_OPTIONS: {
    user: "fixture",
    password: "fixture",
    database: "fixture",
  },
}));
jest.mock("@sps/backend-utils", () => ({ logger: { debug: jest.fn() } }));

it("keeps notifications on one bounded publisher when application transaction connections are unavailable", async () => {
  const blocked = new Promise<void>(() => {});
  const application = {
    notify: jest.fn(() => blocked),
    listen: jest.fn(async () => {}),
    end: jest.fn(),
  };
  const publisher = {
    notify: jest.fn(async () => {}),
    end: jest.fn(async () => {}),
  };
  (postgres as unknown as jest.Mock)
    .mockReturnValueOnce(application)
    .mockReturnValueOnce(publisher);
  expect(getPostgresClient()).toBe(application);
  const bus = getPostgresNotificationBus();
  await bus.listen("channel", () => {});
  await bus.notify("channel", "message");
  await getPostgresNotificationBus().notify("channel", "ack");
  expect(application.listen).toHaveBeenCalledTimes(1);
  expect(application.notify).not.toHaveBeenCalled();
  expect(publisher.notify.mock.calls).toEqual([
    ["channel", "message"],
    ["channel", "ack"],
  ]);
  expect(postgres).toHaveBeenCalledTimes(2);
  expect(postgres).toHaveBeenLastCalledWith(
    expect.objectContaining({
      max: 1,
      connect_timeout: 1,
      query_timeout: 1,
      unref_sockets: true,
    }),
  );
  await resetPostgresClient();
  expect(publisher.end).toHaveBeenCalledWith({ timeout: 0 });
});
