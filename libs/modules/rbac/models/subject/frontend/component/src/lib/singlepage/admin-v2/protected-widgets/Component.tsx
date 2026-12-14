import { memo } from "react";
import { Search } from "lucide-react";
import {
  Button,
  Input,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@sps/shared-ui-shadcn";
import type { IProtectedWidgetAdminSummary } from "@sps/rbac/models/subject/sdk/model";
import type { IComponentPropsExtended } from "./interface";
import { labels } from "./labels";

interface IRowProps {
  language: string;
  item: IProtectedWidgetAdminSummary;
  onOpen: IComponentPropsExtended["onOpen"];
}

const Row = memo(function Row({ language, item, onOpen }: IRowProps) {
  const text = labels(language);
  const title =
    item.title[language.split("-")[0]] ||
    item.title.en ||
    item.title.ru ||
    text.untitled;
  return (
    <TableRow>
      <TableCell className="max-w-72 break-words font-medium">
        {title}
      </TableCell>
      <TableCell className="font-mono text-xs text-muted-foreground">
        {item.id}
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <time dateTime={item.updatedAt}>
          {new Date(item.updatedAt).toLocaleString(language)}
        </time>
      </TableCell>
      <TableCell className="text-right">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={`${text.edit} — ${title}`}
          onClick={(event) => onOpen(item.id, event.currentTarget)}
        >
          {text.edit}
        </Button>
      </TableCell>
    </TableRow>
  );
});

export function Component(props: IComponentPropsExtended) {
  const text = labels(props.language);
  const { data, offset, pageSize } = props;

  return (
    <section
      aria-label={text.title}
      className="space-y-4 rounded-lg border p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="relative block w-full sm:max-w-sm">
          <span className="sr-only">{text.search}</span>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            className="ps-9"
            placeholder={text.search}
            value={props.search}
            onChange={(event) => props.onSearch(event.target.value)}
          />
        </label>
        {data ? (
          <p role="status" className="text-sm text-muted-foreground">
            {text.total}{" "}
            <span className="font-medium tabular-nums text-foreground">
              {data.total}
            </span>
          </p>
        ) : null}
      </div>
      {props.error ? (
        <div className="space-y-2">
          <p role="alert" className="text-sm">
            {text.listError}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={props.onRetry}
          >
            {text.retry}
          </Button>
        </div>
      ) : !data ? (
        <p role="status" className="text-sm text-muted-foreground">
          {text.loading}
        </p>
      ) : !data.items.length ? (
        <p className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">
          {props.search.trim() ? text.noMatches : text.empty}
        </p>
      ) : (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{text.heading}</TableHead>
                <TableHead>{text.widgetId}</TableHead>
                <TableHead>{text.updated}</TableHead>
                <TableHead className="text-right">{text.actions}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((item) => (
                <Row
                  key={item.id}
                  item={item}
                  language={props.language}
                  onOpen={props.onOpen}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {data && (data.total > pageSize || offset > 0) ? (
        <nav
          aria-label={text.pages}
          className="flex flex-wrap items-center justify-between gap-2"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={offset === 0}
            onClick={() => props.onPage(Math.max(0, offset - pageSize))}
          >
            {text.previous}
          </Button>
          <span className="text-sm tabular-nums text-muted-foreground">
            {Math.floor(offset / pageSize) + 1} /{" "}
            {Math.max(1, Math.ceil(data.total / pageSize))}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={offset + pageSize >= data.total}
            onClick={() => props.onPage(offset + pageSize)}
          >
            {text.next}
          </Button>
        </nav>
      ) : null}
    </section>
  );
}
