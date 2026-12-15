import { DEFAULT_ASSUMPTIONS } from "./defaults.js";
import { pruneOverride } from "./overrides.js";
import {
  PLAN_HORIZON_MONTHS,
  type Assumptions,
  type MonthEntry,
  type MonthOverride,
  type Overrides,
} from "./types.js";

/**
 * O fold do registo de eventos para o estado do plano.
 *
 * É a peça que liga as duas metades do sistema: o cliente guarda `assumptions`
 * e `overrides`, a API guarda factos imutáveis, e sem isto o registo é um
 * arquivo que ninguém lê.
 *
 * Puro de propósito — a ordem por `seq`, o sinal das despesas e a recusa de uma
 * asserção com o tipo errado são precisamente os sítios onde um erro não dá
 * erro: dá um plano plausível e errado.
 */

/**
 * Tecto de eventos por fold.
 *
 * Rebenta em vez de alocar em silêncio. O fold precisa do registo inteiro, por
 * isso é o único caminho de leitura sem página; a este ritmo — uns eventos por
 * mês — o registo fica nas centenas durante anos. Quando deixar de ficar, o
 * tecto diz onde, e o trabalho que falta é o snapshot que a arquitetura já
 * descreve: ler um intervalo e gravar uma projeção, numa transação.
 */
export const FOLD_EVENT_CAP = 50_000;

export interface FoldableEvent {
  id: string;
  seq: number;
  type: string;
  payload: unknown;
}

export interface PlanState {
  assumptions: Assumptions;
  overrides: Overrides;
  /** Ids das estratégias activas, por ordem alfabética. */
  strategies: string[];
}

export interface IgnoredEvent {
  seq: number;
  type: string;
  reason: string;
}

export interface FoldResult {
  state: PlanState;
  ignored: IgnoredEvent[];
}

/** Um evento pronto a ir para `POST /events`, ainda sem `id` nem `seq`. */
export interface NewPlanEvent {
  type: string;
  occurredAt: string;
  payload: Record<string, unknown>;
}

/**
 * Acesso indexado às asserções.
 *
 * `Assumptions` não tem index signature de propósito: é isso que faz o
 * compilador recusar `assumptions.rentt2026`. O fold tem de ler uma chave que
 * só existe em tempo de execução, por isso a conversão vive aqui, numa função
 * com nome, e não espalhada por quatro sítios.
 */
function indexed(assumptions: Assumptions): Record<string, unknown> {
  return assumptions as unknown as Record<string, unknown>;
}


// — leitores defensivos do payload ——————————————————————————————————————
//
// A API valida na escrita, mas o fold lê da base de dados e não confia nela:
// uma linha escrita por um script de migração não passou por Zod nenhum, e o
// registo é imutável, por isso essa linha fica lá para sempre.

function fields(payload: unknown): Record<string, unknown> | null {
  return typeof payload === "object" &&
    payload !== null &&
    !Array.isArray(payload)
    ? (payload as Record<string, unknown>)
    : null;
}

function numberAt(
  payload: Record<string, unknown>,
  key: string
): number | null {
  const value = payload[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function monthAt(payload: Record<string, unknown>): number | null {
  const month = numberAt(payload, "month");
  if (month === null) return null;
  return Number.isInteger(month) && month >= 1 && month <= PLAN_HORIZON_MONTHS
    ? month
    : null;
}

function labelAt(payload: Record<string, unknown>): string | null {
  const value = payload["label"];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function textAt(payload: Record<string, unknown>, key: string): string | null {
  const value = payload[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

function boolAt(payload: Record<string, unknown>, key: string): boolean | null {
  const value = payload[key];
  return typeof value === "boolean" ? value : null;
}

/**
 * Aplica uma asserção, ou diz porque não.
 *
 * Duas guardas, e as duas contam. Uma chave que saiu do modelo injectaria uma
 * propriedade que o motor nunca lê — inofensiva à vista e permanente. Um valor
 * do tipo errado é pior: `"2100" - 450` dá 1650 e `"2100" + 450` dá
 * "2100450", por isso uma string num campo numérico não rebenta, dá contas
 * erradas em sítios diferentes.
 */
function applyAssumption(
  assumptions: Assumptions,
  key: string,
  value: unknown,
  base: Assumptions
): string | null {
  if (!Object.prototype.hasOwnProperty.call(base, key)) {
    return `unknown assumption key: ${key}`;
  }

  const expected = typeof indexed(base)[key];
  if (typeof value !== expected) {
    return `type mismatch for ${key}: expected ${expected}, got ${typeof value}`;
  }
  if (typeof value === "number" && !Number.isFinite(value)) {
    return `not a finite number for ${key}`;
  }

  indexed(assumptions)[key] = value;
  return null;
}

/** Encontra o mês onde vive uma entrada, ou `null`. */
function monthOfEntry(overrides: Overrides, entryId: string): number | null {
  for (const [month, override] of Object.entries(overrides)) {
    if (override.entries?.some(entry => entry.id === entryId)) {
      return Number(month);
    }
  }
  return null;
}

/**
 * Dobra o registo até ao estado do plano.
 *
 * A ordem é a de `seq`, não a da entrada e não a de `occurredAt`. Os factos
 * chegam atrasados: o saldo real de outubro pode ser lançado depois de uma
 * despesa de novembro, e ordenar pelo instante do facto faria a correção mais
 * recente perder para o valor que ela corrige. É esta a razão de `seq` existir.
 */
export function foldPlanEvents(
  events: FoldableEvent[],
  base: Assumptions = DEFAULT_ASSUMPTIONS
): FoldResult {
  const assumptions: Assumptions = { ...base };
  const working: Overrides = {};
  const active = new Set<string>();
  const ignored: IgnoredEvent[] = [];

  const ordered = [...events].sort((a, b) => a.seq - b.seq);

  function monthOf(event: FoldableEvent): MonthOverride | string {
    const payload = fields(event.payload);
    if (!payload) return "payload is not an object";
    const month = monthAt(payload);
    if (month === null)
      return `month is missing or outside 1–${PLAN_HORIZON_MONTHS}`;
    working[month] ??= {};
    return working[month];
  }

  for (const event of ordered) {
    const payload = fields(event.payload);
    if (!payload) {
      ignored.push({
        seq: event.seq,
        type: event.type,
        reason: "payload is not an object",
      });
      continue;
    }

    let reason: string | null = null;

    switch (event.type) {
      case "assumption.changed": {
        const key = textAt(payload, "key");
        reason = key
          ? applyAssumption(assumptions, key, payload["value"], base)
          : "key is missing";
        break;
      }

      case "assumptions.reset": {
        Object.assign(assumptions, base);
        break;
      }

      case "balance.observed": {
        const target = monthOf(event);
        const balance = numberAt(payload, "balance");
        if (typeof target === "string") reason = target;
        else if (balance === null) reason = "balance is not a finite number";
        else target.balance = balance;
        break;
      }

      case "salary.observed": {
        const target = monthOf(event);
        const income = numberAt(payload, "income");
        if (typeof target === "string") reason = target;
        else if (income === null) reason = "income is not a finite number";
        else target.income = income;
        break;
      }

      case "costs.observed": {
        const target = monthOf(event);
        const fixedCosts = numberAt(payload, "fixedCosts");
        if (typeof target === "string") reason = target;
        else if (fixedCosts === null)
          reason = "fixedCosts is not a finite number";
        else target.fixedCosts = fixedCosts;
        break;
      }

      case "bitcoin.skipped": {
        const target = monthOf(event);
        const skipped = boolAt(payload, "skipped");
        if (typeof target === "string") reason = target;
        else if (skipped === null) reason = "skipped is not a boolean";
        // `false` não é um ajuste: não aportar é o desvio, aportar é o plano.
        // Daí apagar o campo em vez de o pôr a falso — a poda faz o resto.
        else if (skipped) target.skipBitcoin = true;
        else delete target.skipBitcoin;
        break;
      }

      case "expense.recorded":
      case "income.recorded": {
        const target = monthOf(event);
        const amount = numberAt(payload, "amount");
        const label = labelAt(payload);
        if (typeof target === "string") reason = target;
        else if (amount === null || amount < 0)
          reason = "amount is missing or negative";
        else if (!label) reason = "label is missing";
        else {
          // O sinal pertence ao tipo e é aplicado aqui: o montante do evento é
          // sem sinal, por isso um engano não transforma uma despesa numa
          // entrada. O id da entrada é o id do evento que a criou — é o único
          // identificador estável, e um rótulo não é um ("Livros" duas vezes
          // no mesmo mês são duas entradas).
          const entry: MonthEntry = {
            id: event.id,
            label,
            amount: event.type === "expense.recorded" ? -amount : amount,
          };
          target.entries = [...(target.entries ?? []), entry];
        }
        break;
      }

      case "entry.removed": {
        const entryId = textAt(payload, "entryId");
        if (!entryId) {
          reason = "entryId is missing";
          break;
        }
        // Um id que não existe não é erro: o fold aplica a ordem de gravação e
        // não olha para a frente, por isso uma remoção anterior à criação é um
        // registo impossível, e a resposta certa é a entrada ficar.
        const month = monthOfEntry(working, entryId);
        if (month !== null) {
          const override = working[month];
          override.entries = override.entries?.filter(
            entry => entry.id !== entryId
          );
        }
        break;
      }

      case "override.cleared": {
        const month = monthAt(payload);
        if (month === null) reason = "month is missing or out of range";
        else delete working[month];
        break;
      }

      case "strategy.toggled": {
        const strategyId = textAt(payload, "strategyId");
        const enabled = boolAt(payload, "enabled");
        if (!strategyId) reason = "strategyId is missing";
        else if (enabled === null) reason = "enabled is not a boolean";
        else if (enabled) active.add(strategyId);
        else active.delete(strategyId);
        break;
      }

      default:
        // Nunca um 500. O registo é imutável e pode sobreviver a um tipo: uma
        // entrega que removesse um tipo tornaria o plano inteiro ilegível por
        // causa de uma linha.
        reason = `unknown event type: ${event.type}`;
    }

    if (reason) ignored.push({ seq: event.seq, type: event.type, reason });
  }

  // A poda no fim, e não a cada evento: um mês pode ficar vazio no meio do
  // registo e voltar a ter conteúdo três eventos depois.
  const overrides: Overrides = {};
  for (const month of Object.keys(working)
    .map(Number)
    .sort((a, b) => a - b)) {
    const pruned = pruneOverride(working[month]);
    if (pruned) overrides[month] = pruned;
  }

  return {
    // `Array.from` e não spread: o `shared/` também é compilado pelo tsconfig
    // do cliente, cujo alvo não itera um Set.
    state: { assumptions, overrides, strategies: Array.from(active).sort() },
    ignored,
  };
}

/**
 * O inverso: o estado do plano como a lista de eventos que o reconstrói.
 *
 * É a migração do `localStorage` para o registo. A propriedade que a torna
 * segura é a ida e volta — `estado → eventos → fold → estado` — e ela é
 * verificável sem base de dados, que é a razão de viver aqui.
 *
 * Todos os eventos partilham o mesmo `occurredAt`, porque o `localStorage` não
 * tem datas. Ordenar por `occurredAt` tornaria o plano migrado arbitrário;
 * ordenar por `seq` torna-o exacto.
 */
export function planStateToEvents(
  state: PlanState,
  occurredAt: string | Date,
  base: Assumptions = DEFAULT_ASSUMPTIONS
): NewPlanEvent[] {
  const when =
    typeof occurredAt === "string" ? occurredAt : occurredAt.toISOString();
  const events: NewPlanEvent[] = [];

  const emit = (type: string, payload: Record<string, unknown>): void => {
    events.push({ type, occurredAt: when, payload });
  };

  // Só o que difere do valor por omissão: um registo dos valores por omissão
  // seriam cinquenta eventos a não dizer nada.
  for (const key of Object.keys(base)) {
    const value = indexed(state.assumptions)[key];
    if (value !== indexed(base)[key]) {
      emit("assumption.changed", { key, value });
    }
  }

  const months = Object.keys(state.overrides)
    .map(Number)
    .sort((a, b) => a - b);

  for (const month of months) {
    const override = state.overrides[month];
    if (override.income !== undefined)
      emit("salary.observed", { month, income: override.income });
    if (override.fixedCosts !== undefined)
      emit("costs.observed", { month, fixedCosts: override.fixedCosts });
    if (override.balance !== undefined)
      emit("balance.observed", { month, balance: override.balance });
    if (override.skipBitcoin) emit("bitcoin.skipped", { month, skipped: true });

    for (const entry of override.entries ?? []) {
      const outflow = entry.amount < 0;
      emit(outflow ? "expense.recorded" : "income.recorded", {
        month,
        label: entry.label,
        amount: outflow ? -entry.amount : entry.amount,
      });
    }
  }

  for (const strategyId of [...state.strategies].sort()) {
    emit("strategy.toggled", { strategyId, enabled: true });
  }

  return events;
}

/**
 * Trata uma lista de eventos novos como se tivesse sido gravada nesta ordem.
 *
 * É o que `POST /events` faria, e é o que permite verificar a ida e volta da
 * migração sem base de dados.
 */
export function foldableFrom(events: NewPlanEvent[]): FoldableEvent[] {
  return events.map((event, index) => ({
    id: `migrated-${index + 1}`,
    seq: index + 1,
    type: event.type,
    payload: event.payload,
  }));
}
