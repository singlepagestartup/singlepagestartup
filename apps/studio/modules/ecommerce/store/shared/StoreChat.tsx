import { Component as SocialModuleWidget } from "../../../social/widget";
import { chatId, type IStoreProps } from "./store";

type Props = Pick<IStoreProps, "data" | "en" | "update"> & {
  kind: "order" | "employee";
  recordId: string;
  name: string;
};

export function StoreChat({ data, en, update, kind, recordId, name }: Props) {
  const chat = data.chats[chatId(data.company.id, kind, recordId)];
  const title =
    kind === "order"
      ? en
        ? "Customer chat"
        : "Чат с клиентом"
      : en
        ? "Employee chat"
        : "Чат с сотрудником";
  return (
    <section
      aria-label={title}
      className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
    >
      <SocialModuleWidget
        variant="chat-overview-default"
        embedded
        language={en ? "en" : "ru"}
        chat={{
          id: chat.id,
          name: title,
          description: kind === "order" ? name + " · №" + recordId : name,
          unread: 0,
          icon: "general",
          memberIds: ["alex", chat.memberId],
        }}
        conversation={{
          thread: {
            id: chat.id + "-thread",
            title: name,
            excerpt: "",
            date: "",
            unread: 0,
          },
          messages: chat.messages.map((m) => ({
            ...m,
            author: "Alex",
            role: en ? "You" : "Вы",
            side: "outgoing" as const,
          })),
          onSend: (body, attachments, discussion, modelName) => {
            const entry = {
              id: crypto.randomUUID(),
              discussion,
              modelName,
              body,
              attachments,
              time: new Date().toLocaleTimeString(en ? "en-GB" : "ru-RU", {
                timeStyle: "short",
              }),
            };
            update({
              chats: {
                ...data.chats,
                [chat.id]: { ...chat, messages: [...chat.messages, entry] },
              },
            });
          },
        }}
      />
    </section>
  );
}
