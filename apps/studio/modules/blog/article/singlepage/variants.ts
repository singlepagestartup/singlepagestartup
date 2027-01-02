import { Component as PublicationList } from "./publication-list";
import { Component as PublicationEditor } from "./publication-editor";
import { Component as AdminV2Card } from "./admin-v2-card/index";
import { Component as AdminV2List } from "./admin-v2-list/index";
import { Component as AdminV2Table } from "./admin-v2-table/index";
import { Component as Card } from "./card/index";
import { Component as Cover } from "./cover/index";
import { Component as Featured } from "./featured/index";
import { Component as OverviewDefault } from "./overview-default/index";
import { Component as PrivateContentDefault } from "./private-content-default/index";
import { Component as RelatedDefault } from "./related-default/index";
import { Component as Row } from "./row/index";

export const variants = {
  "publication-list": PublicationList,
  "publication-editor": PublicationEditor,
  "admin-v2-card": AdminV2Card,
  "admin-v2-list": AdminV2List,
  "admin-v2-table": AdminV2Table,
  card: Card,
  cover: Cover,
  featured: Featured,
  "overview-default": OverviewDefault,
  "private-content-default": PrivateContentDefault,
  "related-default": RelatedDefault,
  row: Row,
};
