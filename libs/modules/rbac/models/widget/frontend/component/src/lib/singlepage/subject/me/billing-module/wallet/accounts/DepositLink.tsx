"use client";
import { ArrowDownToLine } from "lucide-react";
import Link from "next/link";
import { Button } from "@sps/shared-ui-shadcn/button";
import { walletDepositHref } from "@sps/rbac/models/subject/sdk/model";

interface IProps {
  language: string;
  walletId?: string;
}

export function DepositLink({ language, walletId }: IProps) {
  return (
    <Button asChild className="w-fit shrink-0 gap-1.5">
      <Link href={walletDepositHref(language, walletId)}>
        <ArrowDownToLine aria-hidden className="size-4" />
        {language === "ru" ? "Пополнить" : "Top up"}
      </Link>
    </Button>
  );
}
