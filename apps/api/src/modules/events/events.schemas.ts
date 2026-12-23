import { z } from "zod";

/** O plano tem 66 meses: 1 é Jul 2026, 66 é Dez 2031. É o índice do motor. */
const planMonth = z.number().int().min(1).max(66);

/**
 * Montante em euros, não negativo.
 *
 * O sinal pertence ao tipo do evento, não ao número: uma despesa é sempre
 * positiva e é o `expense.recorded` que a torna uma saída. Assim um sinal
 * trocado não transforma uma despesa numa entrada. O fold é que aplica o sinal.
 */
const amount = z.number().finite().nonnegative().max(1_000_000);

const label = z.string().trim().min(1).max(120);

/**
 * Os payloads são estritos: um campo desconhecido é 400, não uma coluna jsonb
 * com lixo que ninguém volta a ler.
 *
 * As quatro famílias, e a diferença que mais importa:
 *
 * - **`*.observed`** substitui um número projetado pelo real.
 * - **`*.recorded`** acrescenta uma linha ao mês.
 *
 * `salary.observed` e `income.recorded` estão a um nome de distância e têm
 * efeitos opostos: o primeiro diz «o salário desse mês foi mesmo €2.100» e
 * substitui; o segundo diz «entraram €300 por cima» e acrescenta. Trocá-los
 * duplica ou apaga renda, e o resultado parece plausível nos dois casos.
 */
const payloadByType = {
  "balance.observed": z
    .object({ month: planMonth, balance: z.number().finite() })
    .strict(),
  "salary.observed": z.object({ month: planMonth, income: amount }).strict(),
  "costs.observed": z.object({ month: planMonth, fixedCosts: amount }).strict(),
  "bitcoin.skipped": z
    .object({ month: planMonth, skipped: z.boolean() })
    .strict(),
  "expense.recorded": z.object({ month: planMonth, label, amount }).strict(),
  "income.recorded": z.object({ month: planMonth, label, amount }).strict(),
  /**
   * O id de uma entrada é o id do evento que a criou — daí ser um uuid. É o
   * único identificador estável que uma entrada tem; um rótulo não é um,
   * porque «Livros» duas vezes no mesmo mês são duas entradas.
   */
  "entry.removed": z.object({ entryId: z.string().uuid() }).strict(),
  "override.cleared": z.object({ month: planMonth }).strict(),
  "assumption.changed": z
    .object({
      key: z.string().trim().min(1).max(60),
      value: z.union([z.number().finite(), z.string().max(200), z.boolean()]),
    })
    .strict(),
  /** Sem payload: pôr as asserções nos valores por omissão é o facto inteiro. */
  "assumptions.reset": z.object({}).strict(),
  "strategy.toggled": z
    .object({
      strategyId: z.string().trim().min(1).max(60),
      enabled: z.boolean(),
    })
    .strict(),
} as const;

export const EVENT_TYPES = Object.keys(payloadByType) as [
  PlanEventType,
  ...PlanEventType[],
];

export type PlanEventType = keyof typeof payloadByType;

/** Quando o facto aconteceu — não quando foi registado. */
const occurredAt = z.string().datetime({ offset: true });

/**
 * Uma variante da união, montada a partir do payload.
 *
 * O bloco era repetido por tipo. Com onze tipos, a repetição deixa de ser
 * verbosidade e passa a ser o sítio onde um `occurredAt` esquecido num deles
 * não se vê.
 */
function variant<T extends PlanEventType>(type: T) {
  return z
    .object({
      type: z.literal(type),
      occurredAt,
      payload: payloadByType[type],
    })
    .strict();
}

export const createEventSchema = z
  .discriminatedUnion("type", [
    variant("balance.observed"),
    variant("salary.observed"),
    variant("costs.observed"),
    variant("bitcoin.skipped"),
    variant("expense.recorded"),
    variant("income.recorded"),
    variant("entry.removed"),
    variant("override.cleared"),
    variant("assumption.changed"),
    variant("assumptions.reset"),
    variant("strategy.toggled"),
  ])
  .describe("plan event to append");

export type CreateEventInput = z.infer<typeof createEventSchema>;

/**
 * Listagem paginada. O limite tem teto porque o registo só cresce — uma lista
 * sem fronteira é um defeito à espera que o tempo passe.
 */
export const listEventsSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(200).default(50),
    after: z.coerce.number().int().nonnegative().optional(),
  })
  .strict();

export type ListEventsQuery = z.infer<typeof listEventsSchema>;
