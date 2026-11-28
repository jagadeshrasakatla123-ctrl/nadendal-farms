// INVENTORY AUTOMATION – RULES (Phase 8, module 5). Plain functions, unit tested in tests/unit/stock.test.ts.
// (No imports: this file is run directly by the unit tests. The shop default is LOW_STOCK_AT in productRules.ts.)

/** The level at which the farmer and owner are told stock is low (per product, or the shop default). */
export const alertLevel = (p: { lowStockAt: number | null }, shopDefault: number) => p.lowStockAt ?? shopDefault;

/**
 * What a stock change should trigger.
 *   lowStock    – stock just fell to the alert level or below (sent once until stock is back above it)
 *   clearAlert  – stock is above the level again (so the next fall alerts again)
 *   backInStock – it was sold out and now can be bought again (tell customers who asked)
 */
export function stockEvents(before: number, after: number, level: number, alreadyAlerted: boolean) {
  return {
    lowStock: after <= level && after < before && !alreadyAlerted,
    clearAlert: after > level && alreadyAlerted,
    backInStock: before <= 0 && after > 0,
  };
}

/**
 * How long the stock will last at the recent selling speed (real orders, not cancelled).
 *   perDay    – average units sold per day (1 decimal)
 *   daysLeft  – null when nothing sold recently (can't tell)
 *   restock   – units to add so the stock covers `coverDays` days
 */
export function stockForecast(stock: number, unitsSold: number, days: number, coverDays = 7) {
  const perDay = days > 0 ? unitsSold / days : 0;
  return {
    perDay: Math.round(perDay * 10) / 10,
    daysLeft: perDay > 0 ? Math.floor(stock / perDay) : null,
    restock: perDay > 0 ? Math.max(0, Math.ceil(perDay * coverDays) - stock) : 0,
  };
}
