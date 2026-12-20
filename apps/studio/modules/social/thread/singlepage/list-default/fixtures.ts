import type {
  SocialPreviewProfile,
  SocialThreadListDefaultProps,
} from "./interface";

export const defaultSocialThreadListDefaultProps: SocialThreadListDefaultProps =
  {
    title: "General",
    description: "5 members · 3 threads",
    threads: [
      {
        id: "q1-goals",
        title: "Q1 Goals & OKRs",
        excerpt: "Excellent work this week, everyone...",
        date: "Feb 20",
        unread: 0,
        author: "James",
        active: true,
        pinned: true,
      },
      {
        id: "team-lunch",
        title: "Team Lunch Friday",
        excerpt: "Thai it is! Booked a table at Siam...",
        date: "Feb 21",
        unread: 0,
        author: "David",
      },
      {
        id: "office-wifi",
        title: "Office Wi-Fi Issues",
        excerpt: "Seems to be fixed now. Thanks...",
        date: "Feb 19",
        unread: 0,
        author: "Marcus",
      },
    ],
  };

export const defaultSocialProfiles: SocialPreviewProfile[] = [
  { id: "james", name: "James Carter", context: "CTO" },
  { id: "marcus", name: "Marcus Webb", context: "Lead Engineer" },
  { id: "sarah", name: "Sarah Kim", context: "Head of Product" },
  { id: "david", name: "David Lin", context: "Marketing Lead" },
  { id: "elena", name: "Elena Torres", context: "Designer" },
  { id: "alex", name: "Alex Morgan", context: "You" },
];
