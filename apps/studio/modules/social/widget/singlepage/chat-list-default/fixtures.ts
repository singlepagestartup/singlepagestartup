import type { SocialWidgetChatListDefaultProps } from "./interface";

export const defaultSocialWidgetChatListDefaultProps: SocialWidgetChatListDefaultProps =
  {
    chats: [
      {
        id: "general",
        name: "General",
        description: "Company-wide announcements and discussions",
        unread: 0,
        active: true,
        modelSelection: true,
        icon: "general",
      },
      {
        id: "engineering",
        name: "Engineering",
        description: "Technical discussions, code reviews, and releases",
        unread: 4,
        icon: "engineering",
      },
      {
        id: "design",
        name: "Design",
        description: "Design reviews, UI/UX research, and visual assets",
        unread: 0,
        icon: "design",
      },
      {
        id: "marketing",
        name: "Marketing",
        description: "Campaigns, content strategy, and launch planning",
        unread: 1,
        icon: "marketing",
      },
      {
        id: "random",
        name: "Random",
        description: "Off-topic conversations, music, links, and lunch plans",
        unread: 2,
        icon: "random",
      },
    ],
  };
