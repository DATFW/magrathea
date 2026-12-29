import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  COMPARISON_PRICES,
  DEFAULT_ASSUMPTIONS,
  HOUSE_PRICES,
} from "@shared/finance/defaults";
import { correrPlano } from "@shared/finance/plan";
import { toggleStrategy as toggleStrategyId } from "@shared/finance/strategies";
import { evaluateHouses, rentVsBuy } from "@shared/finance/housing";
import { compareLoans } from "@shared/finance/loan";
import { pruneOverride } from "@shared/finance/overrides";
import type { PlanState } from "@shared/finance/fold";
import type {
  Assumptions,
  CashflowResult,
  HouseScenario,
  LoanComparison,
  MonthOverride,
  Overrides,
  RentVsBuyResult,
} from "@shared/finance/types";
import { createFinanceApi, type CreatePlanEventInput, type FinanceApiConfig } from "./planApi";
import {
  createPlanEvent,
  eventsForOverrideChange,
  eventsForStrategyChange,
  migrateLocalPlan,
} from "./planSync";

const ASSUMPTIONS_KEY = "atlas:finance:assumptions:v1";
const OVERRIDES_KEY = "atlas:finance:overrides:v1";
const STRATEGIES_KEY = "atlas:finance:strategies:v1";

/**
 * Chaves anteriores ao nome ATLAS.
 *
 * O que está guardado são os saldos reais e os ajustes mês a mês — dados que
 * só existem aqui. Renomear a chave sem migrar apagava-os em silêncio: a
 * aplicação abria com os valores por omissão e nada indicaria que se perdeu
 * alguma coisa.
 */
const LEGACY_KEYS: Record<string, string> = {
  "atlas:finance:assumptions:v1": "plano-financeiro:assumptions:v1",
  "atlas:finance:overrides:v1": "plano-financeiro:overrides:v1",
};

interface PlanContextValue {
  assumptions: Assumptions;
  setAssumption: <K extends keyof Assumptions>(
    key: K,
    value: Assumptions[K]
  ) => void;
  resetAssumptions: () => void;
  isModified: boolean;

  overrides: Overrides;
  /** Aplica um ajuste ao mês; passar `undefined` num campo remove aquele ajuste. */
  setOverride: (month: number, patch: Partial<MonthOverride>) => void;
  clearOverride: (month: number) => void;
  clearAllOverrides: () => void;
  addEntry: (month: number, label: string, amount: number) => void;

  /**
   * As alavancas ligadas.
   *
   * Vivem aqui e não na página que as mostra, e essa é a correcção: a
   * `Estrategias` guardava-as em estado local, por isso ligar «adiar a saída
   * para janeiro» mudava os números **daquela página** e mais nada. O
   * livro-razão, os caminhos e a superfície continuavam a falar de um plano
   * onde a alavanca não existia — três vistas do mesmo plano a discordar entre
   * si, sem ninguém dar por isso.
   */
  strategies: string[];
  /** Liga ou desliga uma alavanca, desligando as do mesmo grupo. */
  toggleStrategy: (id: string) => void;
  clearStrategies: () => void;

  /**
   * Os pressupostos **com as alavancas aplicadas**.
   *
   * `assumptions` é o que a pessoa escreveu e é o que se edita; isto é o que
   * se simula. A distinção não é cosmética: um painel que corra o motor com os
   * pressupostos crus mostra um plano onde as alavancas ligadas não existem, e
   * foi exactamente isso que aconteceu na primeira tentativa desta mudança —
   * o livro-razão passou a reagir às alavancas e o conselho, os caminhos e a
   * superfície não, porque cada um deles chama o motor por sua conta.
   *
   * Quem **mostra** o plano usa `cashflow`. Quem **simula** alternativas a
   * partir dele usa isto.
   */
  effectiveAssumptions: Assumptions;
  removeEntry: (month: number, entryId: string) => void;
  overriddenMonths: number;

  cashflow: CashflowResult;
  houses: HouseScenario[];
  comparison: [HouseScenario, HouseScenario];
  rentVsBuyA: RentVsBuyResult;
  rentVsBuyB: RentVsBuyResult;
  loans: LoanComparison;
  /** Renda mensal de referência para a capacidade de crédito. */
  referenceIncome: number;
  syncError: Error | null;
}

const PlanContext = createContext<PlanContextValue | null>(null);

type PlanMutation = (state: PlanState, occurredAt: string) => {
  next: PlanState;
  events: CreatePlanEventInput[];
};

function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

/**
 * Lê a chave actual; se estiver vazia, recupera a antiga e promove-a.
 *
 * A migração acontece na leitura e não no arranque para correr uma só vez por
 * chave, sem um passo de inicialização que teria de saber de todas elas.
 */
function load<T>(key: string, fallback: T, merge?: (parsed: unknown) => T): T {
  if (typeof window === "undefined") return fallback;
  try {
    let stored = window.localStorage.getItem(key);

    if (stored === null) {
      const legacy = LEGACY_KEYS[key];
      const previous = legacy ? window.localStorage.getItem(legacy) : null;
      if (previous !== null) {
        window.localStorage.setItem(key, previous);
        window.localStorage.removeItem(legacy as string);
        stored = previous;
      }
    }

    if (!stored) return fallback;
    const parsed = JSON.parse(stored);
    return merge ? merge(parsed) : (parsed as T);
  } catch {
    return fallback;
  }
}

function persist(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* modo privado / quota — a simulação continua em memória */
  }
}

export function PlanProvider({
  children,
  apiConfig,
}: {
  children: ReactNode;
  apiConfig?: FinanceApiConfig;
}) {
  const [assumptions, setAssumptions] = useState<Assumptions>(() =>
    load(ASSUMPTIONS_KEY, DEFAULT_ASSUMPTIONS, parsed => ({
      // Merge para que campos novos do modelo não fiquem undefined em sessões antigas.
      ...DEFAULT_ASSUMPTIONS,
      ...(parsed as Partial<Assumptions>),
    }))
  );
  const [overrides, setOverrides] = useState<Overrides>(() =>
    load<Overrides>(OVERRIDES_KEY, {})
  );
  const [strategies, setStrategies] = useState<string[]>(() =>
    load<string[]>(STRATEGIES_KEY, [], parsed =>
      Array.isArray(parsed) ? parsed.filter(x => typeof x === "string") : []
    )
  );

  const api = useMemo(
    () => (apiConfig ? createFinanceApi(apiConfig) : null),
    [apiConfig]
  );
  const planStateRef = useRef<PlanState>({ assumptions, overrides, strategies });
  const apiQueueRef = useRef<Promise<void>>(Promise.resolve());
  const initializationRef = useRef<{
    api: NonNullable<typeof api>;
    promise: Promise<void>;
  } | null>(null);
  const [syncError, setSyncError] = useState<Error | null>(null);

  const commitPlanState = useCallback((state: PlanState) => {
    planStateRef.current = state;
    setAssumptions(state.assumptions);
    setOverrides(state.overrides);
    setStrategies(state.strategies);
  }, []);

  const clearLocalPlan = useCallback(() => {
    for (const key of [
      ASSUMPTIONS_KEY,
      OVERRIDES_KEY,
      STRATEGIES_KEY,
      ...Object.values(LEGACY_KEYS),
    ]) {
      window.localStorage.removeItem(key);
    }
  }, []);

  const initializeApi = useCallback(
    (apiInstance: NonNullable<typeof api>): Promise<void> => {
      const current = initializationRef.current;
      if (current?.api === apiInstance) return current.promise;

      const promise = migrateLocalPlan(
        apiInstance,
        planStateRef.current,
        window.localStorage,
        clearLocalPlan
      ).then(result => {
        commitPlanState(result.state);
        setSyncError(null);
      });
      initializationRef.current = { api: apiInstance, promise };
      void promise.catch(error => setSyncError(asError(error)));
      return promise;
    },
    [clearLocalPlan, commitPlanState]
  );

  useEffect(() => {
    if (!api) return;
    void initializeApi(api).catch(() => undefined);
  }, [api, initializeApi]);

  const mutatePlan = useCallback(
    (mutation: PlanMutation) => {
      if (!api) {
        const result = mutation(planStateRef.current, new Date().toISOString());
        commitPlanState(result.next);
        persist(ASSUMPTIONS_KEY, result.next.assumptions);
        persist(OVERRIDES_KEY, result.next.overrides);
        persist(STRATEGIES_KEY, result.next.strategies);
        return;
      }

      const ready = initializeApi(api);
      const operation = apiQueueRef.current.then(async () => {
        try {
          await ready;
          const result = mutation(planStateRef.current, new Date().toISOString());
          if (result.events.length === 0) {
            commitPlanState(result.next);
            return;
          }
          for (const planEvent of result.events) {
            await api.createEvent(planEvent);
          }
          const response = await api.getPlanState();
          commitPlanState(response.state);
          setSyncError(null);
        } catch (error) {
          try {
            const response = await api.getPlanState();
            commitPlanState(response.state);
          } catch {
            // Keep the last known state; the original request error is exposed below.
          }
          setSyncError(asError(error));
        }
      });
      apiQueueRef.current = operation;
    },
    [api, commitPlanState, initializeApi]
  );

  const toggleStrategy = useCallback(
    (id: string) =>
      mutatePlan((current, occurredAt) => {
        const nextStrategies = toggleStrategyId(current.strategies, id);
        return {
          next: { ...current, strategies: nextStrategies },
          events: eventsForStrategyChange(current.strategies, nextStrategies, occurredAt),
        };
      }),
    [mutatePlan]
  );

  const clearStrategies = useCallback(
    () =>
      mutatePlan((current, occurredAt) => ({
        next: { ...current, strategies: [] },
        events: eventsForStrategyChange(current.strategies, [], occurredAt),
      })),
    [mutatePlan]
  );

  const setAssumption = useCallback(
    <K extends keyof Assumptions>(key: K, value: Assumptions[K]) => {
      mutatePlan((current, occurredAt) => {
        if (Object.is(current.assumptions[key], value))
          return { next: current, events: [] };
        const assumptions = { ...current.assumptions, [key]: value };
        return {
          next: { ...current, assumptions },
          events: [createPlanEvent("assumption.changed", { key, value }, occurredAt)],
        };
      });
    },
    [mutatePlan]
  );

  const resetAssumptions = useCallback(
    () =>
      mutatePlan((current, occurredAt) => ({
        next: { ...current, assumptions: DEFAULT_ASSUMPTIONS },
        events: [createPlanEvent("assumptions.reset", {}, occurredAt)],
      })),
    [mutatePlan]
  );

  const setOverride = useCallback(
    (month: number, patch: Partial<MonthOverride>) => {
      mutatePlan((current, occurredAt) => {
        const previous = current.overrides[month];
        const merged = pruneOverride({ ...previous, ...patch });
        const overrides = { ...current.overrides };
        if (merged) overrides[month] = merged;
        else delete overrides[month];
        return {
          next: { ...current, overrides },
          events: eventsForOverrideChange(month, previous, merged ?? undefined, occurredAt),
        };
      });
    },
    [mutatePlan]
  );

  const clearOverride = useCallback(
    (month: number) => {
      mutatePlan((current, occurredAt) => {
        const overrides = { ...current.overrides };
        delete overrides[month];
        return {
          next: { ...current, overrides },
          events: current.overrides[month]
            ? [createPlanEvent("override.cleared", { month }, occurredAt)]
            : [],
        };
      });
    },
    [mutatePlan]
  );

  const clearAllOverrides = useCallback(
    () =>
      mutatePlan((current, occurredAt) => ({
        next: { ...current, overrides: {} },
        events: Object.keys(current.overrides)
          .map(Number)
          .sort((left, right) => left - right)
          .map(month => createPlanEvent("override.cleared", { month }, occurredAt)),
      })),
    [mutatePlan]
  );

  const addEntry = useCallback(
    (month: number, label: string, amount: number) => {
      mutatePlan((current, occurredAt) => {
        const entries = current.overrides[month]?.entries ?? [];
        const overrides = { ...current.overrides };
        overrides[month] = {
          ...current.overrides[month],
          entries: [
            ...entries,
            { id: `${month}-${Date.now().toString(36)}`, label, amount },
          ],
        };
        const expense = amount < 0;
        return {
          next: { ...current, overrides },
          events: [
            createPlanEvent(
              expense ? "expense.recorded" : "income.recorded",
              { month, label, amount: Math.abs(amount) },
              occurredAt
            ),
          ],
        };
      });
    },
    [mutatePlan]
  );

  const removeEntry = useCallback(
    (month: number, entryId: string) => {
      mutatePlan((current, occurredAt) => {
        const entries = (current.overrides[month]?.entries ?? []).filter(
          entry => entry.id !== entryId
        );
        const merged = pruneOverride({
          ...current.overrides[month],
          entries: entries.length ? entries : undefined,
        });
        const overrides = { ...current.overrides };
        if (merged) overrides[month] = merged;
        else delete overrides[month];
        return {
          next: { ...current, overrides },
          events:
            entries.length === (current.overrides[month]?.entries ?? []).length
              ? []
              : [createPlanEvent("entry.removed", { entryId }, occurredAt)],
        };
      });
    },
    [mutatePlan]
  );

  const derived = useMemo(() => {
    // As alavancas, os saldos reais e os ajustes, por esta ordem, e o motor a
    // seguir. Mudou-se de sítio — está em `correrPlano` — porque deixou de
    // haver um só leitor: a sombra anda no mundo, fora do React, e precisa do
    // **mesmo** plano. Duas projecções divergiriam na primeira correcção feita
    // só numa delas, e uma sombra a citar números que o livro-razão não mostra
    // é pior do que uma sombra calada.
    const { effectiveAssumptions, cashflow } = correrPlano({
      assumptions,
      overrides,
      strategies,
    });
    const raiseYear = cashflow.years.find(
      y => y.year === effectiveAssumptions.postMasterRaiseYear
    );
    const referenceIncome =
      raiseYear?.averageMonthlyIncome ??
      cashflow.years[cashflow.years.length - 1].averageMonthlyIncome;

    const houses = evaluateHouses(
      effectiveAssumptions,
      cashflow.months,
      HOUSE_PRICES,
      referenceIncome
    );
    const findHouse = (price: number) =>
      houses.find(h => h.price === price) ??
      evaluateHouses(
        effectiveAssumptions,
        cashflow.months,
        [price],
        referenceIncome
      )[0];

    return {
      effectiveAssumptions,
      cashflow,
      houses,
      comparison: [
        findHouse(COMPARISON_PRICES[0]),
        findHouse(COMPARISON_PRICES[1]),
      ] as [HouseScenario, HouseScenario],
      rentVsBuyA: rentVsBuy(
        effectiveAssumptions,
        COMPARISON_PRICES[0],
        effectiveAssumptions.postMasterRaiseYear
      ),
      rentVsBuyB: rentVsBuy(
        effectiveAssumptions,
        COMPARISON_PRICES[1],
        effectiveAssumptions.postMasterRaiseYear
      ),
      loans: compareLoans(effectiveAssumptions),
      referenceIncome,
    };
  }, [assumptions, overrides, strategies]);

  const value = useMemo<PlanContextValue>(
    () => ({
      assumptions,
      setAssumption,
      resetAssumptions,
      isModified:
        JSON.stringify(assumptions) !== JSON.stringify(DEFAULT_ASSUMPTIONS),
      overrides,
      setOverride,
      clearOverride,
      clearAllOverrides,
      addEntry,
      removeEntry,
      strategies,
      toggleStrategy,
      clearStrategies,
      overriddenMonths: Object.keys(overrides).length,
      syncError,
      ...derived,
    }),
    [
      assumptions,
      setAssumption,
      resetAssumptions,
      overrides,
      setOverride,
      clearOverride,
      clearAllOverrides,
      addEntry,
      removeEntry,
      strategies,
      toggleStrategy,
      clearStrategies,
      syncError,
      derived,
    ]
  );

  return <PlanContext.Provider value={value}>{children}</PlanContext.Provider>;
}

export function usePlan(): PlanContextValue {
  const context = useContext(PlanContext);
  if (!context)
    throw new Error("usePlan deve ser usado dentro de <PlanProvider>");
  return context;
}
