import type { IStoreSettlementWallet } from "@sps/rbac/models/subject/sdk/model";

interface IProps {
  wallet: Pick<IStoreSettlementWallet, "title">;
  language: string;
}

export function CompanyWalletTitle({ wallet, language }: IProps) {
  return (
    wallet.title || (language === "ru" ? "Счёт компании" : "Company account")
  );
}
