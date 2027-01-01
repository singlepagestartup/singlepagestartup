import type { IComponentProps, ArticleComment } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type {
  ArticleComment,
  ProfileArticleFindByIdCommentFindDefaultProps,
} from "./interface";

export function ProfileArticleFindByIdCommentFindDefault({
  comments = defaultProfileArticleFindByIdCommentFindDefaultProps.comments,
}: IComponentProps = {}) {
  return <ClientComponent comments={comments} />;
}

export const defaultProfileArticleFindByIdCommentFindDefaultProps = {
  comments: [
    {
      id: "c1",
      author: "Alex Rivera",
      avatar: "",
      date: "Feb 19, 2026",
      text: "Great breakdown! We were on the fence between Startup and Enterprise, but this made it clear that Startup covers everything we need right now.",
      likes: 12,
      replies: [
        {
          id: "c1r1",
          author: "Sarah Kim",
          avatar: "",
          date: "Feb 19, 2026",
          text: "Glad it helped, Alex! You can always upgrade later if your needs change.",
          likes: 4,
        },
      ],
    },
    {
      id: "c2",
      author: "Nina Patel",
      avatar: "",
      date: "Feb 20, 2026",
      text: "The annual billing tip saved us quite a bit. Wish I had read this earlier!",
      likes: 8,
    },
  ] as ArticleComment[],
};
