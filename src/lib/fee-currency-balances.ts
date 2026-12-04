export type FeeCurrencyBalance = {
  currency: string;
  balanceMinor: number;
};

export function groupFeeBalancesByCurrency(
  invoiceBalances: readonly FeeCurrencyBalance[],
  definedCurrencies: readonly string[],
): FeeCurrencyBalance[] {
  const balances = new Map<string, number>();
  for (const currency of definedCurrencies) {
    if (!balances.has(currency)) balances.set(currency, 0);
  }

  for (const { currency, balanceMinor } of invoiceBalances) {
    const total = (balances.get(currency) ?? 0) + balanceMinor;
    if (!Number.isSafeInteger(total)) {
      throw new Error("Outstanding fee balance exceeds the supported range.");
    }
    balances.set(currency, total);
  }

  return [...balances].map(([currency, balanceMinor]) => ({
    currency,
    balanceMinor,
  }));
}
