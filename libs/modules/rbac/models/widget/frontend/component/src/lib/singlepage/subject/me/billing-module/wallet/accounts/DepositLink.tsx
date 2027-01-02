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
    <Button
      asChild
      variant={walletId ? "default" : "outline"}
      className="min-h-11 w-fit gap-2 rounded-xl font-semibold"
    >
      <Link href={walletDepositHref(language, walletId)}>
        <ArrowDownToLine aria-hidden className="size-5" />
        {language === "ru" ? "Пополнить" : "Top up"}
      </Link>
    </Button>
  );
}
