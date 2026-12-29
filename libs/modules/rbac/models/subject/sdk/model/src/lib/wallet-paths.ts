export interface IWalletLocation {
  language: string;
  storeId?: string;
  walletId?: string;
  section?: "transactions" | "transfer" | "exchange" | "settings";
  transactionId?: string;
  currencyId?: string;
}

export function walletDepositHref(language: string, walletId?: string) {
  const query = walletId
    ? "?depositWalletId=" + encodeURIComponent(walletId)
    : "";
  return (
    "/" + encodeURIComponent(language) + "/ecommerce" + query + "#wallet-plans"
  );
}

export function walletHref({
  language,
  storeId,
  walletId,
  section,
  transactionId,
  currencyId,
}: IWalletLocation) {
  const subject = `/${encodeURIComponent(language)}/rbac/subjects`;
  const scope = storeId
    ? `${subject}/ecommerce-module/stores/${encodeURIComponent(storeId)}`
    : subject;
  const list = `${scope}/billing-module/wallets`;
  if (!walletId) return list;
  const account = `${list}/${encodeURIComponent(walletId)}`;
  if (transactionId)
    return `${account}/transactions/${encodeURIComponent(transactionId)}`;
  const page = section ? `${account}/${section}` : account;
  return currencyId
    ? `${page}?currencyId=${encodeURIComponent(currencyId)}`
    : page;
}
