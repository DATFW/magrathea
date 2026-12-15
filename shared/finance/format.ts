const eur = new Intl.NumberFormat("pt-PT", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

const eurPrecise = new Intl.NumberFormat("pt-PT", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});

const percent = new Intl.NumberFormat("pt-PT", {
  style: "percent",
  maximumFractionDigits: 1,
});

/** Taxas de juro precisam de duas casas: 7,45% e 7,81% não são a mesma coisa. */
const percentPrecise = new Intl.NumberFormat("pt-PT", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const formatRate = (value: number) => percentPrecise.format(value);
export const formatEur = (value: number) => eur.format(value);
export const formatEurPrecise = (value: number) => eurPrecise.format(value);
export const formatBrl = (value: number) => brl.format(value);
export const formatPercent = (value: number) => percent.format(value);

/** Valor com sinal explícito — para colunas de fluxo de caixa. */
export function formatSigned(value: number): string {
  if (Math.abs(value) < 0.5) return "—";
  return `${value > 0 ? "+" : "−"}${eur.format(Math.abs(value))}`;
}

/** Abreviação para eixos de gráfico: €12,4k. */
export function formatCompactEur(value: number): string {
  if (Math.abs(value) >= 1000)
    return `€${(value / 1000).toFixed(1).replace(".", ",")}k`;
  return `€${Math.round(value)}`;
}
