import { Component as AuthorOverviewDefault } from "./author-overview-default";
import { Component as AuthorBylineDefault } from "./author-byline-default";
import { Component as AuthorCardDefault } from "./author-card-default";
import { Component as AccountMenu } from "./account-menu/index";
import { Component as AdminV2Card } from "./admin-v2-card/index";
import { Component as AdminV2Table } from "./admin-v2-table/index";
import { Component as ArticleFindByIdCommentFormDefault } from "./article-find-by-id-comment-form-default/index";
import { Component as Author } from "./author/index";
import { Component as AuthorFindByIdOverviewDefault } from "./author-find-by-id-overview-default/index";
import { Component as Byline } from "./byline/index";
import { Component as Card } from "./card/index";
import { Component as Compact } from "./compact/index";
import { Component as FindRow } from "./find-row/index";
import { Component as OverviewDefault } from "./overview/default/index";

export const variants = {
  "author-overview-default": AuthorOverviewDefault,
  "author-byline-default": AuthorBylineDefault,
  "author-card-default": AuthorCardDefault,
  "account-menu": AccountMenu,
  "admin-v2-card": AdminV2Card,
  "admin-v2-table": AdminV2Table,
  "article-find-by-id-comment-form-default": ArticleFindByIdCommentFormDefault,
  author: Author,
  "author-find-by-id-overview-default": AuthorFindByIdOverviewDefault,
  byline: Byline,
  card: Card,
  compact: Compact,
  "find-row": FindRow,
  "overview-default": OverviewDefault,
};
