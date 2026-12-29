import { describe, expect, it, vi } from "vitest";
import { DEFAULT_ASSUMPTIONS } from "@shared/finance/defaults";
import { foldPlanEvents, type PlanState } from "@shared/finance/fold";
import type { EventResponseDto } from "./planApi";
import {
  eventsForOverrideChange,
  eventsForStrategyChange,
  migrateLocalPlan,
  PLAN_MIGRATION_KEY,
} from "./planSync";
import type { FinancePlanApi } from "./planSync";

const occurredAt = "2026-12-29T12:00:00.000Z";

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
    clear: () => values.clear(),
    key: index => [...values.keys()][index] ?? null,
    get length() {
      return values.size;
    },
  } as Storage;
}

function fakeApi(options: {
  failOnAttempt?: number;
  failAfterCommit?: number;
  initialEvents?: EventResponseDto[];
} = {}) {
  const events = [...(options.initialEvents ?? [])];
  let attempts = 0;

  const api: FinancePlanApi = {
    async getPlanState() {
      const folded = foldPlanEvents(
        events.map(event => ({
          id: event.id,
          seq: event.seq,
          type: event.type,
          payload: event.payload,
        })),
        DEFAULT_ASSUMPTIONS
      );
      return {
        state: folded.state,
        events: {
          count: events.length,
          lastSeq: events.length ? events[events.length - 1].seq : null,
        },
        ignored: folded.ignored,
      };
    },
    async getEvents({ after = 0, limit = 50 } = {}) {
      const items = events.filter(event => event.seq > after).slice(0, limit);
      return {
        items,
        nextCursor: items.length === limit ? items[items.length - 1].seq : null,
      };
    },
    async createEvent(event) {
      attempts += 1;
      if (attempts === options.failOnAttempt) throw new Error("offline");
      const seq = events.length + 1;
      const response: EventResponseDto = {
        id: `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`,
        seq,
        type: event.type,
        occurredAt: event.occurredAt,
        recordedAt: occurredAt,
        payload: event.payload,
      };
      events.push(response);
      if (attempts === options.failAfterCommit) throw new Error("response lost");
      return response;
    },
  };

  return { api, events, attempts: () => attempts };
}

const localState: PlanState = {
  assumptions: { ...DEFAULT_ASSUMPTIONS, rent2026: 520 },
  overrides: {
    2: {
      balance: 4300,
      entries: [{ id: "2-old-local-id", label: "Dentista", amount: -80 }],
    },
  },
  strategies: ["pause-btc"],
};

describe("eventos de mutações do plano", () => {
  it("emite um evento por campo modificado", () => {
    expect(
      eventsForOverrideChange(
        4,
        undefined,
        { income: 2100, fixedCosts: 870, balance: 4300, skipBitcoin: true },
        occurredAt
      ).map(({ type }) => type)
    ).toEqual([
      "salary.observed",
      "costs.observed",
      "balance.observed",
      "bitcoin.skipped",
    ]);
  });

  it("limpa o mês e reemite os campos restantes ao remover um campo sem evento próprio", () => {
    const events = eventsForOverrideChange(
      2,
      {
        income: 2100,
        balance: 4300,
        entries: [{ id: "local-id", label: "Dentista", amount: -80 }],
      },
      {
        balance: 4300,
        entries: [{ id: "local-id", label: "Dentista", amount: -80 }],
      },
      occurredAt
    );

    expect(events).toEqual([
      { type: "override.cleared", occurredAt, payload: { month: 2 } },
      {
        type: "balance.observed",
        occurredAt,
        payload: { month: 2, balance: 4300 },
      },
      {
        type: "expense.recorded",
        occurredAt,
        payload: { month: 2, label: "Dentista", amount: 80 },
      },
    ]);
  });

  it("emite bitcoin.skipped false para retirar somente esse ajuste", () => {
    expect(
      eventsForOverrideChange(
        3,
        { skipBitcoin: true, balance: 3000 },
        { balance: 3000 },
        occurredAt
      )
    ).toEqual([
      { type: "bitcoin.skipped", occurredAt, payload: { month: 3, skipped: false } },
    ]);
  });

  it("emite desligamentos e ativações para refletir o novo conjunto de estratégias", () => {
    expect(
      eventsForStrategyChange(["pause-btc", "br-loan"], ["pause-btc", "delay-move"], occurredAt)
    ).toEqual([
      {
        type: "strategy.toggled",
        occurredAt,
        payload: { strategyId: "br-loan", enabled: false },
      },
      {
        type: "strategy.toggled",
        occurredAt,
        payload: { strategyId: "delay-move", enabled: true },
      },
    ]);
  });
});

describe("migração do plano local para eventos", () => {
  it("migra estado local, confirma o estado remoto e só então limpa os dados locais", async () => {
    const storage = memoryStorage();
    const clearLocalState = vi.fn();
    const { api, events } = fakeApi();

    const result = await migrateLocalPlan(
      api,
      localState,
      storage,
      clearLocalState,
      occurredAt
    );

    expect(events.map(event => event.type)).toEqual([
      "assumption.changed",
      "balance.observed",
      "expense.recorded",
      "strategy.toggled",
    ]);
    expect(result.state.assumptions.rent2026).toBe(520);
    expect(result.state.overrides[2].entries?.[0].id).toBe(events[2].id);
    expect(result.state.strategies).toEqual(["pause-btc"]);
    expect(clearLocalState).toHaveBeenCalledOnce();
    expect(storage.getItem(PLAN_MIGRATION_KEY)).toBeNull();
  });

  it("retoma após falha sem reenviar eventos já confirmados", async () => {
    const storage = memoryStorage();
    const clearLocalState = vi.fn();
    const interrupted = fakeApi({ failAfterCommit: 2 });

    await expect(
      migrateLocalPlan(
        interrupted.api,
        localState,
        storage,
        clearLocalState,
        occurredAt
      )
    ).rejects.toThrow("response lost");

    expect(interrupted.events).toHaveLength(2);
    expect(clearLocalState).not.toHaveBeenCalled();
    expect(storage.getItem(PLAN_MIGRATION_KEY)).not.toBeNull();

    const resumedApi: FinancePlanApi = {
      ...interrupted.api,
      async createEvent(event) {
        const seq = interrupted.events.length + 1;
        const response: EventResponseDto = {
          id: `00000000-0000-4000-8000-${String(seq).padStart(12, "0")}`,
          seq,
          type: event.type,
          occurredAt: event.occurredAt,
          recordedAt: occurredAt,
          payload: event.payload,
        };
        interrupted.events.push(response);
        return response;
      },
    };

    const result = await migrateLocalPlan(
      resumedApi,
      localState,
      storage,
      clearLocalState,
      occurredAt
    );

    expect(interrupted.events).toHaveLength(4);
    expect(interrupted.attempts()).toBe(2);
    expect(result.state.overrides[2].entries?.[0].id).toBe(interrupted.events[2].id);
    expect(clearLocalState).toHaveBeenCalledOnce();
  });

  it("não importa nem limpa o localStorage se já existe histórico remoto", async () => {
    const existing: EventResponseDto = {
      id: "00000000-0000-4000-8000-000000000001",
      seq: 1,
      type: "balance.observed",
      occurredAt,
      recordedAt: occurredAt,
      payload: { month: 1, balance: 1234 },
    };
    const storage = memoryStorage();
    const clearLocalState = vi.fn();
    const { api, events, attempts } = fakeApi({ initialEvents: [existing] });

    const result = await migrateLocalPlan(
      api,
      localState,
      storage,
      clearLocalState,
      occurredAt
    );

    expect(result.state.overrides[1].balance).toBe(1234);
    expect(result.state.assumptions).toEqual(DEFAULT_ASSUMPTIONS);
    expect(events).toHaveLength(1);
    expect(attempts()).toBe(0);
    expect(clearLocalState).not.toHaveBeenCalled();
  });

  it("mantém o snapshot e o journal se a confirmação final divergir", async () => {
    const storage = memoryStorage();
    const clearLocalState = vi.fn();
    const fake = fakeApi();
    let reads = 0;
    const api: FinancePlanApi = {
      ...fake.api,
      async getPlanState() {
        reads += 1;
        const response = await fake.api.getPlanState();
        if (reads === 1) return response;
        return {
          ...response,
          state: {
            ...response.state,
            assumptions: { ...response.state.assumptions, rent2026: 999 },
          },
        };
      },
    };

    await expect(
      migrateLocalPlan(api, localState, storage, clearLocalState, occurredAt)
    ).rejects.toThrow("does not match the local migration snapshot");

    expect(clearLocalState).not.toHaveBeenCalled();
    expect(storage.getItem(PLAN_MIGRATION_KEY)).not.toBeNull();
    expect(fake.events).toHaveLength(4);
  });

  it("retoma a limpeza usando o snapshot do journal se as chaves locais já foram removidas", async () => {
    const storage = memoryStorage();
    const fake = fakeApi();
    let cleanupAttempts = 0;
    let localValuesPresent = true;
    const clearLocalState = vi.fn(() => {
      cleanupAttempts += 1;
      localValuesPresent = false;
      if (cleanupAttempts === 1) throw new Error("cleanup interrupted");
    });

    await expect(
      migrateLocalPlan(fake.api, localState, storage, clearLocalState, occurredAt)
    ).rejects.toThrow("cleanup interrupted");
    expect(localValuesPresent).toBe(false);

    const result = await migrateLocalPlan(
      fake.api,
      {
        assumptions: DEFAULT_ASSUMPTIONS,
        overrides: {},
        strategies: [],
      },
      storage,
      clearLocalState,
      occurredAt
    );

    expect(result.state.assumptions.rent2026).toBe(520);
    expect(fake.events).toHaveLength(4);
    expect(clearLocalState).toHaveBeenCalledTimes(2);
    expect(storage.getItem(PLAN_MIGRATION_KEY)).toBeNull();
  });

  it("ignora assumptions desconhecidas ou não representadas nos eventos e preserva o journal", async () => {
    const assumptionsWithUnknown = {
      ...DEFAULT_ASSUMPTIONS,
      rent2026: 520,
      legacyAssumption: 99,
    };
    const stateWithUnknown: PlanState = {
      assumptions: assumptionsWithUnknown,
      overrides: {},
      strategies: [],
    };
    const storage = memoryStorage();
    const clearLocalState = vi.fn();
    const fake = fakeApi();
    let cleanupAttempts = 0;
    const interruptOnce = vi.fn(() => {
      cleanupAttempts += 1;
      if (cleanupAttempts === 1) throw new Error("cleanup interrupted");
    });

    await expect(
      migrateLocalPlan(fake.api, stateWithUnknown, storage, interruptOnce, occurredAt)
    ).rejects.toThrow("cleanup interrupted");

    const saved = storage.getItem(PLAN_MIGRATION_KEY);
    expect(saved).not.toBeNull();
    const journal = JSON.parse(String(saved));
    expect(journal.sourceState.assumptions.legacyAssumption).toBe(99);

    const result = await migrateLocalPlan(
      fake.api,
      stateWithUnknown,
      storage,
      clearLocalState,
      occurredAt
    );

    expect(fake.events.map(event => event.type)).toEqual(["assumption.changed"]);
    expect(result.state.assumptions).toEqual({
      ...DEFAULT_ASSUMPTIONS,
      rent2026: 520,
    });
    expect(clearLocalState).toHaveBeenCalledOnce();
    expect(storage.getItem(PLAN_MIGRATION_KEY)).toBeNull();
  });

  it("aceita skipBitcoin false na comparação sem emitir evento para esse campo", async () => {
    const state: PlanState = {
      assumptions: DEFAULT_ASSUMPTIONS,
      overrides: {
        2: { skipBitcoin: false },
        3: { balance: 3000, skipBitcoin: false },
      },
      strategies: [],
    };
    const storage = memoryStorage();
    const clearLocalState = vi.fn();
    const fake = fakeApi();

    const result = await migrateLocalPlan(fake.api, state, storage, clearLocalState, occurredAt);

    expect(fake.events).toEqual([
      expect.objectContaining({
        type: "balance.observed",
        payload: { month: 3, balance: 3000 },
      }),
    ]);
    expect(result.state.overrides).toEqual({ 3: { balance: 3000 } });
    expect(clearLocalState).toHaveBeenCalledOnce();
  });

  it("aceita overrides com lista de entradas vazia na migração", async () => {
    const state: PlanState = {
      assumptions: DEFAULT_ASSUMPTIONS,
      overrides: {
        2: { entries: [] },
        3: { balance: 2500, entries: [] },
      },
      strategies: [],
    };
    const storage = memoryStorage();
    const clearLocalState = vi.fn();
    const fake = fakeApi();

    const result = await migrateLocalPlan(fake.api, state, storage, clearLocalState, occurredAt);

    expect(fake.events).toEqual([
      expect.objectContaining({
        type: "balance.observed",
        payload: { month: 3, balance: 2500 },
      }),
    ]);
    expect(result.state.overrides).toEqual({ 3: { balance: 2500 } });
    expect(clearLocalState).toHaveBeenCalledOnce();
  });

  it("aceita overrides vazios mesmo quando nenhum evento precisa ser emitido", async () => {
    const state: PlanState = {
      assumptions: DEFAULT_ASSUMPTIONS,
      overrides: {
        1: {},
        2: { skipBitcoin: false, entries: [] },
      },
      strategies: [],
    };
    const storage = memoryStorage();
    const clearLocalState = vi.fn();
    const fake = fakeApi();

    const result = await migrateLocalPlan(fake.api, state, storage, clearLocalState, occurredAt);

    expect(fake.events).toEqual([]);
    expect(result.state.overrides).toEqual({});
    expect(result.migrated).toBe(true);
    expect(clearLocalState).toHaveBeenCalledOnce();
  });

  it("aceita estratégias duplicadas comparando com o conjunto deduplicado pelo fold", async () => {
    const state: PlanState = {
      assumptions: DEFAULT_ASSUMPTIONS,
      overrides: {},
      strategies: ["pause-btc", "br-loan", "pause-btc"],
    };
    const storage = memoryStorage();
    const clearLocalState = vi.fn();
    const fake = fakeApi();

    const result = await migrateLocalPlan(fake.api, state, storage, clearLocalState, occurredAt);

    expect(result.state.strategies).toEqual(["br-loan", "pause-btc"]);
    expect(clearLocalState).toHaveBeenCalledOnce();
  });

  it("aceita labels com espaços nas pontas ou vazias normalizadas pelo fold e preserva o journal", async () => {
    const state: PlanState = {
      assumptions: DEFAULT_ASSUMPTIONS,
      overrides: {
        2: {
          entries: [
            { id: "local-1", label: "  Dentista  ", amount: -80 },
            { id: "local-2", label: "   ", amount: -20 },
            { id: "local-3", label: "", amount: 50 },
          ],
        },
        4: {
          entries: [{ id: "local-4", label: "   ", amount: 15 }],
        },
      },
      strategies: [],
    };
    const storage = memoryStorage();
    const clearLocalState = vi.fn();
    const fake = fakeApi();
    let cleanupAttempts = 0;
    const interruptOnce = vi.fn(() => {
      cleanupAttempts += 1;
      if (cleanupAttempts === 1) throw new Error("cleanup interrupted");
    });

    await expect(
      migrateLocalPlan(fake.api, state, storage, interruptOnce, occurredAt)
    ).rejects.toThrow("cleanup interrupted");

    const saved = storage.getItem(PLAN_MIGRATION_KEY);
    expect(saved).not.toBeNull();
    const journal = JSON.parse(String(saved));
    expect(journal.sourceState.overrides[2].entries).toEqual(state.overrides[2].entries);
    expect(journal.sourceState.overrides[4].entries).toEqual(state.overrides[4].entries);

    const result = await migrateLocalPlan(
      fake.api,
      state,
      storage,
      clearLocalState,
      occurredAt
    );

    expect(result.state.overrides).toEqual({
      2: {
        entries: [{ id: fake.events[0].id, label: "Dentista", amount: -80 }],
      },
    });
    expect(clearLocalState).toHaveBeenCalledOnce();
    expect(storage.getItem(PLAN_MIGRATION_KEY)).toBeNull();
  });

  it("continua rejeitando divergência real no estado remoto após normalizar o snapshot esperado", async () => {
    const assumptionsWithUnknown = {
      ...DEFAULT_ASSUMPTIONS,
      rent2026: 520,
      legacyAssumption: 99,
    };
    const state: PlanState = {
      assumptions: assumptionsWithUnknown,
      overrides: {
        2: {
          skipBitcoin: false,
          entries: [{ id: "local-1", label: "  Dentista  ", amount: -80 }],
        },
      },
      strategies: ["pause-btc", "pause-btc"],
    };
    const storage = memoryStorage();
    const clearLocalState = vi.fn();
    const fake = fakeApi();
    let reads = 0;
    const api: FinancePlanApi = {
      ...fake.api,
      async getPlanState() {
        reads += 1;
        const response = await fake.api.getPlanState();
        if (reads === 1) return response;
        return {
          ...response,
          state: {
            ...response.state,
            overrides: {
              2: {
                entries: [{ id: fake.events[1].id, label: "Outro", amount: -80 }],
              },
            },
          },
        };
      },
    };

    await expect(
      migrateLocalPlan(api, state, storage, clearLocalState, occurredAt)
    ).rejects.toThrow("does not match the local migration snapshot");

    expect(clearLocalState).not.toHaveBeenCalled();
    expect(storage.getItem(PLAN_MIGRATION_KEY)).not.toBeNull();
  });
});
