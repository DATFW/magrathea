/** Projeção pública do estado do serviço. Sem I/O, sem decisões. */
export interface HealthResponseDto {
  status: "ok";
  uptimeSeconds: number;
}

export function toHealthResponse(uptimeSeconds: number): HealthResponseDto {
  return { status: "ok", uptimeSeconds: Math.floor(uptimeSeconds) };
}
