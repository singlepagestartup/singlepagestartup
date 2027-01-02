import type { SocialMessageBubbleDefaultProps } from "./interface";

export const defaultReactionOptions = [
  "👍",
  "❤️",
  "😂",
  "😮",
  "😢",
  "🎉",
  "🔥",
  "👀",
];

export const defaultSocialMessageBubbleDefaultProps: SocialMessageBubbleDefaultProps =
  {
    id: "message-review",
    author: "Jane Cooper",
    role: "Product lead",
    body: "I’ve attached our meeting notes. Can you check the delivery dates before we send the proposal?",
    time: "10:42",
    side: "incoming",
    attachments: [
      {
        id: "file-review",
        name: "meeting-notes.md",
        size: "18 KB",
      },
    ],
    reactions: ["eyes", "+1"],
    reactionOptions: defaultReactionOptions,
  };
