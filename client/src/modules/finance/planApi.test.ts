import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createEvent,
  createFinanceApi,
  getEvents,
  getPlanState,
  FinanceApiError,
} from "./planApi";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("finance plan API", () => {
  it("reads the reconstructed plan state", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse({
        state: {
          assumptions: { salary2026: 2100 },
          overrides: { 2: { balance: 4300 } },
          strategies: ["pause-btc"],
        },
        events: { count: 3, lastSeq: 42 },
        ignored: [{ seq: 2, type: "plano.inventado", reason: "unknown event type" }],
      }));

    const result = await getPlanState({
      token: "secret-token",
      baseUrl: "https://example.test/api/v1",
      fetchImpl,
    });

    expect(result.state.assumptions).toEqual({ salary2026: 2100 });
    expect(result.state.overrides).toEqual({ 2: { balance: 4300 } });
    expect(result.state.strategies).toEqual(["pause-btc"]);
    expect(result.events.count).toBe(3);
    expect(result.events.lastSeq).toBe(42);
    expect(result.ignored).toEqual([
      { seq: 2, type: "plano.inventado", reason: "unknown event type" },
    ]);
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://example.test/api/v1/plan/state",
      expect.objectContaining({
        headers: expect.objectContaining({
          Accept: "application/json",
          Authorization: "Bearer secret-token",
        }),
      })
    );
  });

  it("paginates events with after and limit", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({
      items: [{
        id: "01234567-89ab-4cde-8fab-0123456789ab",
        seq: 42,
        type: "balance.observed",
        occurredAt: "2026-12-24T12:00:00.000Z",
        recordedAt: "2026-12-24T12:00:01.000Z",
        payload: { month: 2, balance: 4300 },
      }],
      nextCursor: 42,
    }));

    const result = await getEvents(
      {
        token: "secret-token",
        baseUrl: "https://example.test/api/v1",
        fetchImpl,
      },
      { after: 42, limit: 20 }
    );

    expect(result.items).toHaveLength(1);
    expect(result.nextCursor).toBe(42);
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://example.test/api/v1/events?limit=20&after=42",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer secret-token",
        }),
      })
    );
  });

  it("posts one event with Bearer and JSON headers", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({
      id: "01234567-89ab-4cde-8fab-0123456789ab",
      seq: 7,
      type: "expense.recorded",
      occurredAt: "2026-12-24T12:00:00.000Z",
      recordedAt: "2026-12-24T12:00:01.000Z",
      payload: { month: 2, label: "Dentista", amount: 80 },
    }, 201));

    const event = {
      type: "expense.recorded" as const,
      occurredAt: "2026-12-24T12:00:00.000Z",
      payload: { month: 2, label: "Dentista", amount: 80 },
    };

    const result = await createEvent(
      {
        token: "secret-token",
        baseUrl: "https://example.test/api/v1",
        fetchImpl,
      },
      event
    );

    expect(result.id).toBe("01234567-89ab-4cde-8fab-0123456789ab");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://example.test/api/v1/events",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify(event),
        headers: expect.objectContaining({
          Accept: "application/json",
          Authorization: "Bearer secret-token",
          "Content-Type": "application/json",
        }),
      })
    );
  });

  it("translates an HTTP error body", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid event",
        details: [{ path: "payload.month", message: "Invalid" }],
      },
    }, 400));

    await expect(createEvent(
      {
        token: "secret-token",
        baseUrl: "https://example.test/api/v1",
        fetchImpl,
      },
      {
        type: "override.cleared",
        occurredAt: "2026-12-24T12:00:00.000Z",
        payload: { month: 2 },
      }
    )).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Invalid event",
      details: [{ path: "payload.month", message: "Invalid" }],
    } satisfies Partial<FinanceApiError>);
  });

  it("does not retry a failed POST", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({
      error: { code: "INTERNAL_ERROR", message: "Internal server error" },
    }, 500));

    const api = createFinanceApi({
      token: "secret-token",
      baseUrl: "https://example.test/api/v1",
      fetchImpl,
    });

    await expect(api.createEvent({
      type: "assumptions.reset",
      occurredAt: "2026-12-24T12:00:00.000Z",
      payload: {},
    })).rejects.toBeInstanceOf(FinanceApiError);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
