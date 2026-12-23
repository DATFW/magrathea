import type { MonthOverride } from "./types.js";

/**
 * Remove os campos ausentes de um override e devolve `null` se não sobrar nada.
 *
 * Um override vazio é lixo: um objeto morto no mapa fazia `overriddenMonths`
 * contar meses sem ajuste nenhum, e o motor marcava `hasOverride` num mês que
 * não tem nada.
 *
 * Vive aqui, e não no `PlanContext` nem no fold, porque os dois precisam da
 * mesma definição de «vazio» — duas definições divergiriam no primeiro campo
 * novo, e divergiriam em silêncio.
 */
export function pruneOverride(override: MonthOverride): MonthOverride | null {
  const cleaned: MonthOverride = {};
  if (override.income !== undefined) cleaned.income = override.income;
  if (override.fixedCosts !== undefined)
    cleaned.fixedCosts = override.fixedCosts;
  if (override.balance !== undefined) cleaned.balance = override.balance;
  if (override.skipBitcoin) cleaned.skipBitcoin = true;
  if (override.entries?.length) cleaned.entries = override.entries;
  return Object.keys(cleaned).length > 0 ? cleaned : null;
}
