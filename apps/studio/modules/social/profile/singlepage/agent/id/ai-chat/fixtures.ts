import type { IProjectAgent } from "./resolver";

export const knowledgeAgent: IProjectAgent = {
  id: "knowledge-assistant",
  name: "Помощник по документам",
  description: "Работает со знаниями и файлами проекта.",
  // Professional instructions belong to the Skills linked to this shared Profile.
  role: "",
};
