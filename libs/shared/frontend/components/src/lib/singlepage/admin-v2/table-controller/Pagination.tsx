"use client";

import type { ReactNode } from "react";
import { Button } from "@sps/shared-ui-shadcn";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface ITablePaginationProps {
  canGoPrevious: boolean;
  canGoNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  children?: ReactNode;
}

export function TablePagination({
  canGoPrevious,
  canGoNext,
  onPrevious,
  onNext,
  children,
}: ITablePaginationProps) {
  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        {children}
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!canGoPrevious}
            onClick={onPrevious}
            className="gap-1"
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
            Prev
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!canGoNext}
            onClick={onNext}
            className="gap-1"
            aria-label="Next page"
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </section>
  );
}
