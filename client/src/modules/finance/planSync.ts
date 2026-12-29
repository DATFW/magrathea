import {
  foldableFrom,
  foldPlanEvents,
  planStateToEvents,
  type NewPlanEvent,
  type PlanState,
} from "@shared/finance/fold";
import { DEFAULT_ASSUMPTIONS } from "@shared/finance/defaults";
import type { MonthOverride } from "@shared/finance/types";
import type {
  CreatePlanEventInput,
  EventResponseDto,
} from "./planApi";
import { createFinanceApi } from "./planApi";

export const PLAN_MIGRATION_KEY = "atlas:finance:migration:v1";

export type FinancePlanApi = ReturnType<typeof createFinanceApi>;

export function createPlanEvent(
  type: CreatePlanEventInput["type"],
  payload: Record<string, unknown>,
  occurredAt: string
): CreatePlanEventInput {
  return { type, payload, occurredAt } as CreatePlanEventInput;
}

export function eventsForOverrideChange(
  month: number,
  previous: MonthOverride | undefined,
  next: MonthOverride | undefined,
  occurredAt: string
): CreatePlanEventInput[] {
  if (sameOverride(previous, next)) return [];

  const removesUnclearableField =
    (previous?.income !== undefined && next?.income === undefined) ||
    (previous?.fixedCosts !== undefined && next?.fixedCosts === undefined) ||
    (previous?.balance !== undefined && next?.balance === undefined) ||
    !sameEntries(previous?.entries ?? [], next?.entries ?? []);

  if (removesUnclearableField) {
    return [
      createPlanEvent("override.cleared", { month }, occurredAt),
      ...overrideReplayEvents(month, next, occurredAt),
    ];
  }

  const events: CreatePlanEventInput[] = [];
  if (next?.income !== undefined && next.income !== previous?.income)
    events.push(createPlanEvent("salary.observed", { month, income: next.income }, occurredAt));
  if (next?.fixedCosts !== undefined && next.fixedCosts !== previous?.fixedCosts)
    events.push(createPlanEvent("costs.observed", { month, fixedCosts: next.fixedCosts }, occurredAt));
  if (next?.balance !== undefined && next.balance !== previous?.balance)
    events.push(createPlanEvent("balance.observed", { month, balance: next.balance }, occurredAt));
  if (Boolean(next?.skipBitcoin) !== Boolean(previous?.skipBitcoin))
    events.push(createPlanEvent("bitcoin.skipped", { month, skipped: Boolean(next?.skipBitcoin) }, occurredAt));
  return events;
}

function sameOverride(
  left: MonthOverride | undefined,
  right: MonthOverride | undefined
): boolean {
  return (
    left?.income === right?.income &&
    left?.fixedCosts === right?.fixedCosts &&
    left?.balance === right?.balance &&
    Boolean(left?.skipBitcoin) === Boolean(right?.skipBitcoin) &&
    sameEntries(left?.entries ?? [], right?.entries ?? [])
  );
}

function sameEntries(
  left: NonNullable<MonthOverride["entries"]>,
  right: NonNullable<MonthOverride["entries"]>
): boolean {
  return (
    left.length === right.length &&
    left.every(
      (entry, index) =>
        entry.id === right[index].id &&
        entry.label === right[index].label &&
        entry.amount === right[index].amount
    )
  );
}

export function eventsForStrategyChange(
  previousStrategies: string[],
  nextStrategies: string[],
  occurredAt: string
): CreatePlanEventInput[] {
  const previous = new Set(previousStrategies);
  const next = new Set(nextStrategies);
  const events: CreatePlanEventInput[] = [];
  for (const strategyId of Array.from(previous)) {
    if (!next.has(strategyId))
      events.push(createPlanEvent("strategy.toggled", { strategyId, enabled: false }, occurredAt));
  }
  for (const strategyId of Array.from(next)) {
    if (!previous.has(strategyId))
      events.push(createPlanEvent("strategy.toggled", { strategyId, enabled: true }, occurredAt));
  }
  return events;
}

function overrideReplayEvents(
  month: number,
  override: MonthOverride | undefined,
  occurredAt: string
): CreatePlanEventInput[] {
  if (!override) return [];
  const events: CreatePlanEventInput[] = [];
  if (override.income !== undefined)
    events.push(createPlanEvent("salary.observed", { month, income: override.income }, occurredAt));
  if (override.fixedCosts !== undefined)
    events.push(createPlanEvent("costs.observed", { month, fixedCosts: override.fixedCosts }, occurredAt));
  if (override.balance !== undefined)
    events.push(createPlanEvent("balance.observed", { month, balance: override.balance }, occurredAt));
  if (override.skipBitcoin)
    events.push(createPlanEvent("bitcoin.skipped", { month, skipped: true }, occurredAt));
  for (const entry of override.entries ?? []) {
    const expense = entry.amount < 0;
    events.push(
      createPlanEvent(
        expense ? "expense.recorded" : "income.recorded",
        { month, label: entry.label, amount: Math.abs(entry.amount) },
        occurredAt
      )
    );
  }
  return events;
}

interface MigrationJournal {
  version: 1;
  occurredAt: string;
  sourceState: PlanState;
  events: NewPlanEvent[];
  confirmed: (EventResponseDto | null)[];
}

export async function migrateLocalPlan(
  api: FinancePlanApi,
  localState: PlanState,
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">,
  clearLocalState: () => void,
  occurredAt: string | Date = new Date()
): Promise<{ state: PlanState; migrated: boolean }> {
  const storedJournal = storage.getItem(PLAN_MIGRATION_KEY);
  let journal = storedJournal ? parseJournal(storedJournal) : null;

  if (!journal) {
    const remote = await api.getPlanState();
    if (remote.events.count > 0) {
      return { state: remote.state, migrated: false };
    }

    const eventTime =
      typeof occurredAt === "string" ? occurredAt : occurredAt.toISOString();
    const events = planStateToEvents(localState, eventTime, DEFAULT_ASSUMPTIONS);
    if (events.length === 0) {
      const verified = await api.getPlanState();
      assertStateMatches(localState, verified.state);
      clearLocalState();
      return { state: verified.state, migrated: true };
    }

    journal = {
      version: 1,
      occurredAt: eventTime,
      sourceState: localState,
      events,
      confirmed: events.map(() => null),
    };
    saveJournal(storage, journal);
  }

  const existingEvents = await listAllEvents(api);
  reconcileJournal(journal, existingEvents);
  saveJournal(storage, journal);

  for (let index = 0; index < journal.events.length; index += 1) {
    if (journal.confirmed[index]) continue;

    const event = journal.events[index] as CreatePlanEventInput;
    const created = await api.createEvent(event);
    journal.confirmed[index] = created;
    saveJournal(storage, journal);
  }

  const verified = await api.getPlanState();
  assertStateMatches(journal.sourceState, verified.state);
  clearLocalState();
  storage.removeItem(PLAN_MIGRATION_KEY);

  return { state: verified.state, migrated: true };
}

function parseJournal(raw: string): MigrationJournal {
  const parsed = JSON.parse(raw) as Partial<MigrationJournal>;
  if (
    parsed.version !== 1 ||
    typeof parsed.occurredAt !== "string" ||
    typeof parsed.sourceState !== "object" ||
    parsed.sourceState === null ||
    !Array.isArray(parsed.events) ||
    !Array.isArray(parsed.confirmed) ||
    parsed.confirmed.length !== parsed.events.length
  ) {
    throw new Error("Invalid saved finance migration journal");
  }
  return parsed as MigrationJournal;
}

function saveJournal(
  storage: Pick<Storage, "setItem">,
  journal: MigrationJournal
): void {
  storage.setItem(PLAN_MIGRATION_KEY, JSON.stringify(journal));
}

async function listAllEvents(api: FinancePlanApi): Promise<EventResponseDto[]> {
  const events: EventResponseDto[] = [];
  let after = 0;

  while (true) {
    const page = await api.getEvents({ after, limit: 200 });
    events.push(...page.items);
    if (page.nextCursor === null) return events;
    if (page.nextCursor <= after) {
      throw new Error("Event pagination did not advance during plan migration");
    }
    after = page.nextCursor;
  }
}

function reconcileJournal(
  journal: MigrationJournal,
  remoteEvents: EventResponseDto[]
): void {
  const usedIds = new Set<string>();

  for (let index = 0; index < journal.events.length; index += 1) {
    const receipt = journal.confirmed[index];
    if (receipt && remoteEvents.some(event => event.id === receipt.id)) {
      usedIds.add(receipt.id);
      continue;
    }

    journal.confirmed[index] = null;
    const pending = journal.events[index];
    const match = remoteEvents.find(
      event =>
        !usedIds.has(event.id) &&
        event.type === pending.type &&
        event.occurredAt === pending.occurredAt &&
        stableJson(event.payload) === stableJson(pending.payload)
    );
    if (match) {
      journal.confirmed[index] = match;
      usedIds.add(match.id);
    }
  }
}

const COMPARISON_OCCURRED_AT = "1970-01-01T00:00:00.000Z";

function representableState(state: PlanState): PlanState {
  const events = planStateToEvents(
    state,
    COMPARISON_OCCURRED_AT,
    DEFAULT_ASSUMPTIONS
  );
  return foldPlanEvents(foldableFrom(events), DEFAULT_ASSUMPTIONS).state;
}

function assertStateMatches(expected: PlanState, actual: PlanState): void {
  const expectedState = representableState(expected);
  if (stableJson(withoutEntryIds(expectedState)) !== stableJson(withoutEntryIds(actual))) {
    throw new Error("Remote plan state does not match the local migration snapshot");
  }
}

type OverrideWithoutEntryIds = Omit<MonthOverride, "entries"> & {
  entries?: Omit<NonNullable<MonthOverride["entries"]>[number], "id">[];
};

type PlanStateWithoutEntryIds = Omit<PlanState, "overrides"> & {
  overrides: Record<string, OverrideWithoutEntryIds>;
};

function withoutEntryIds(state: PlanState): PlanStateWithoutEntryIds {
  const overrides: Record<string, OverrideWithoutEntryIds> = Object.fromEntries(
    Object.entries(state.overrides).map(([month, override]): [string, OverrideWithoutEntryIds] => [
      month,
      {
        ...override,
        entries: override.entries?.map(({ id: _id, ...entry }) => entry),
      },
    ])
  );
  return {
    ...state,
    overrides,
    strategies: [...state.strategies].sort(),
  };
}

function stableJson(value: unknown): string {
  return JSON.stringify(sortObjectKeys(value));
}

function sortObjectKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortObjectKeys);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, nested]) => [key, sortObjectKeys(nested)])
  );
}