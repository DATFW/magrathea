import type { Assumptions, Overrides } from "@shared/finance/types";

const importMetaEnv = (
  import.meta as ImportMeta & { env?: Record<string, string | undefined> }
).env;

export const DEFAULT_FINANCE_API_BASE_URL =
  importMetaEnv?.VITE_API_BASE_URL?.trim() || "/api/v1";

export interface FinanceApiConfig {
  token: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

export interface ApiErrorDetail {
  path: string;
  message: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}

export class FinanceApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: ApiErrorDetail[];

  constructor(status: number, code: string, message: string, details?: ApiErrorDetail[]) {
    super(message);
    this.name = "FinanceApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface PlanStateResponseDto {
  state: {
    assumptions: Assumptions;
    overrides: Overrides;
    strategies: string[];
  };
  events: {
    count: number;
    lastSeq: number | null;
  };
  ignored: {
    seq: number;
    type: string;
    reason: string;
  }[];
}

export interface EventResponseDto {
  id: string;
  seq: number;
  type: string;
  occurredAt: string;
  recordedAt: string;
  payload: unknown;
}

export interface EventListResponseDto {
  items: EventResponseDto[];
  nextCursor: number | null;
}

export interface GetEventsParams {
  after?: number;
  limit?: number;
}

function validateGetEventsParams(params: GetEventsParams): void {
  if (
    params.limit !== undefined &&
    (!Number.isInteger(params.limit) || params.limit < 1 || params.limit > 200)
  ) {
    throw new RangeError("limit must be an integer between 1 and 200");
  }

  if (
    params.after !== undefined &&
    (!Number.isInteger(params.after) || params.after < 0)
  ) {
    throw new RangeError("after must be a non-negative integer");
  }
}

export type CreatePlanEventInput =
  | {
      type: "balance.observed";
      occurredAt: string;
      payload: { month: number; balance: number };
    }
  | {
      type: "salary.observed";
      occurredAt: string;
      payload: { month: number; income: number };
    }
  | {
      type: "costs.observed";
      occurredAt: string;
      payload: { month: number; fixedCosts: number };
    }
  | {
      type: "bitcoin.skipped";
      occurredAt: string;
      payload: { month: number; skipped: boolean };
    }
  | {
      type: "expense.recorded";
      occurredAt: string;
      payload: { month: number; label: string; amount: number };
    }
  | {
      type: "income.recorded";
      occurredAt: string;
      payload: { month: number; label: string; amount: number };
    }
  | {
      type: "entry.removed";
      occurredAt: string;
      payload: { entryId: string };
    }
  | {
      type: "override.cleared";
      occurredAt: string;
      payload: { month: number };
    }
  | {
      type: "assumption.changed";
      occurredAt: string;
      payload: {
        key: string;
        value: number | string | boolean;
      };
    }
  | {
      type: "assumptions.reset";
      occurredAt: string;
      payload: Record<string, never>;
    }
  | {
      type: "strategy.toggled";
      occurredAt: string;
      payload: { strategyId: string; enabled: boolean };
    };

function normalizedBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "") || "/";
}

async function parseError(response: Response): Promise<FinanceApiError> {
  let body: ApiErrorBody | undefined;
  try {
    body = (await response.json()) as ApiErrorBody;
  } catch {
    body = undefined;
  }

  if (body?.error) {
    return new FinanceApiError(
      response.status,
      body.error.code,
      body.error.message,
      body.error.details
    );
  }

  return new FinanceApiError(
    response.status,
    "HTTP_ERROR",
    `HTTP ${response.status}`
  );
}

async function requestJson<T>(
  config: FinanceApiConfig,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const fetchImpl = config.fetchImpl ?? fetch;
  const baseUrl = normalizedBaseUrl(config.baseUrl ?? DEFAULT_FINANCE_API_BASE_URL);
  const response = await fetchImpl(`${baseUrl}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${config.token}`,
      ...init.headers,
    },
  });

  if (!response.ok) throw await parseError(response);

  return (await response.json()) as T;
}

export async function getPlanState(
  config: FinanceApiConfig
): Promise<PlanStateResponseDto> {
  return requestJson<PlanStateResponseDto>(config, "/plan/state");
}

export async function getEvents(
  config: FinanceApiConfig,
  params: GetEventsParams = {}
): Promise<EventListResponseDto> {
  validateGetEventsParams(params);

  const search = new URLSearchParams();
  if (params.limit !== undefined) search.set("limit", String(params.limit));
  if (params.after !== undefined) search.set("after", String(params.after));

  const query = search.toString();
  return requestJson<EventListResponseDto>(
    config,
    `/events${query ? `?${query}` : ""}`
  );
}

export async function createEvent(
  config: FinanceApiConfig,
  event: CreatePlanEventInput
): Promise<EventResponseDto> {
  return requestJson<EventResponseDto>(config, "/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(event),
  });
}

export function createFinanceApi(config: FinanceApiConfig) {
  return {
    getPlanState: () => getPlanState(config),
    getEvents: (params: GetEventsParams = {}) => getEvents(config, params),
    createEvent: (event: CreatePlanEventInput) => createEvent(config, event),
  };
}
