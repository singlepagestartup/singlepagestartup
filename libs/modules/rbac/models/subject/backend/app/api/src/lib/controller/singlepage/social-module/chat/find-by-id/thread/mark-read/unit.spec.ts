jest.mock("@sps/shared-backend-api", () => ({
  ...jest.requireActual("@sps/shared-backend-api"),
  withConsistencyTransaction: (_db: unknown, run: () => Promise<unknown>) =>
    run(),
}));
import { Handler } from "./index";

function request(messageId: string) {
  return {
    req: {
      param: (key: string) =>
        ({
          id: "reader",
          socialModuleChatId: "chat",
          socialModuleThreadId: "thread",
        })[key],
      parseBody: async () => ({ data: JSON.stringify({ messageId }) }),
    },
    header: jest.fn(),
    json: jest.fn((data) => data),
  } as any;
}

it("rejects malformed markers before querying the database", async () => {
  const readableMessageProfile = jest.fn();
  const handler = new Handler({
    chatActivityRead: { readableMessageProfile },
  } as never);
  await expect(handler.execute(request("invalid"))).rejects.toThrow(
    "valid message ID",
  );
  expect(readableMessageProfile).not.toHaveBeenCalled();
});

it("marks the requested thread for the owner resolved by the route", async () => {
  const marker = "d90885ce-d1c3-4049-9130-ce93b1a88797";
  const repository = {
    readableMessageProfile: jest.fn().mockResolvedValue(undefined),
    socialThreadActivity: jest.fn().mockResolvedValue([]),
  };
  const handler = new Handler({
    repository,
    chatActivityRead: repository,
    modules: { social: { profilesToMessages: { markRead: jest.fn() } } },
  } as never);

  await expect(handler.execute(request(marker))).resolves.toEqual({
    data: { threadId: "thread", unreadCount: 0, chatUnreadCount: 0 },
  });
  expect(repository.readableMessageProfile).toHaveBeenCalledWith({
    subjectId: "reader",
    chatId: "chat",
    threadId: "thread",
    messageId: marker,
  });
});
