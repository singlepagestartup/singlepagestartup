"use client";

import { ChatWorkspace } from "../social-module-chat-list/ClientComponent";
import { variant, type IComponentProps } from "./interface";

export function ChatDefault({ language = "en" }: IComponentProps = {}) {
  return <ChatWorkspace variant={variant} language={language} />;
}
