import { useMemo } from "react";
import { usePlan } from "@/modules/finance/PlanContext";
import { DEFAULT_ASSUMPTIONS } from "@shared/finance/defaults";
import { formatEur } from "@shared/finance/format";
import type { Assumptions } from "@shared/finance/types";

/**
 * A casa — os gastos fixos.
 *
 * O banco responde «o que acontece se…» sobre decisões grandes e pontuais —
 * uma saída pesada, um empréstimo, uma propina. O mercado lança um gasto num
 * mês. Faltava
 * o meio-termo, que é o que de facto drena a conta: o que sai **todos os
 * meses** e cresce sozinho com o reajuste anual.
 *
 * É por isso que a casa é um lugar e não uma aba do banco. Mudar de aluguel
 * não é uma decisão de banqueiro: é uma decisão de onde se vive, e tem o seu
 * sítio no mapa.
 *
 * Os quatro números são os que o motor usa para os fixos. Dois são quantias e
 * dois são taxas, e as taxas são onde está o veneno: 4% ao ano num aluguel de
 * €500 são €20 no primeiro ano e €108 no quinto. Por isso os cinco anos
 * aparecem ao lado de cada taxa — uma percentagem sozinha não assusta ninguém.
 */

interface Campo {
  id: keyof Assumptions;
  label: string;
  /** O que o número é: uma quantia em euros ou uma taxa anual. */
  tipo: "euros" | "taxa";
  nota: string;
}

const CAMPOS: Campo[] = [
  {
    id: "rent2026",
    label: "Aluguel",
    tipo: "euros",
    nota: "O que sai todos os meses pela casa.",
  },
  {
    id: "rentGrowth",
    label: "Reajuste do aluguel",
    tipo: "taxa",
    nota: "Ao ano. Aplica-se em cada aniversário do contrato.",
  },
  {
    id: "variableCosts",
    label: "Custos variáveis",
    tipo: "euros",
    nota: "Comida, transportes, contas — o resto do mês.",
  },
  {
    id: "costGrowth",
    label: "Inflação dos custos",
    tipo: "taxa",
    nota: "Ao ano. É a parte que ninguém decide e mesmo assim sobe.",
  },
];

/** O que uma quantia mensal custa em cinco anos, com o seu reajuste. */
function cincoAnos(mensal: number, taxa: number): number {
  let total = 0;
  for (let ano = 0; ano < 5; ano++) total += mensal * Math.pow(1 + taxa, ano) * 12;
  return total;
}

export default function Home() {
  const { assumptions, setAssumption, cashflow } = usePlan();

  const apertado = useMemo(() => {
    let pior = cashflow.months[0];
    for (const m of cashflow.months) if (m.balance < pior.balance) pior = m;
    return pior;
  }, [cashflow]);

  const fixosHoje = assumptions.rent2026 + assumptions.variableCosts;
  const fixosOriginais =
    DEFAULT_ASSUMPTIONS.rent2026 + DEFAULT_ASSUMPTIONS.variableCosts;

  const cincoAnosTotal =
    cincoAnos(assumptions.rent2026, assumptions.rentGrowth) +
    cincoAnos(assumptions.variableCosts, assumptions.costGrowth);

  const mudado = CAMPOS.some(
    c => assumptions[c.id] !== DEFAULT_ASSUMPTIONS[c.id]
  );

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-[#bda985] px-4 py-3">
        <h2 className="font-[var(--pixel-font)] text-sm text-[#4a3012]">
          A casa
        </h2>
        <p className="mt-1 text-xs text-[#6b5a40]">
          O que sai todos os meses, e o que isso faz em cinco anos.
        </p>
      </header>

      <dl className="grid grid-cols-3 gap-px border-b border-[#cdba96] bg-[#d6c49c]">
        <div className="bg-[#e4d6b7] px-3 py-2">
          <dt className="text-[10px] uppercase tracking-wide text-[#786849]">
            Fixos por mês
          </dt>
          <dd className="mt-0.5 text-sm tabular-nums text-[#3f3326]">
            {formatEur(fixosHoje)}
          </dd>
          {fixosHoje !== fixosOriginais && (
            <dd className="text-[10px] tabular-nums text-[#80704f]">
              eram {formatEur(fixosOriginais)}
            </dd>
          )}
        </div>
        <div className="bg-[#e4d6b7] px-3 py-2">
          <dt className="text-[10px] uppercase tracking-wide text-[#786849]">
            Em cinco anos
          </dt>
          <dd className="mt-0.5 text-sm tabular-nums text-[#3f3326]">
            {formatEur(cincoAnosTotal)}
          </dd>
          <dd className="text-[10px] text-[#80704f]">com os reajustes</dd>
        </div>
        <div className="bg-[#e4d6b7] px-3 py-2">
          <dt className="text-[10px] uppercase tracking-wide text-[#786849]">
            Mês mais apertado
          </dt>
          <dd
            className={`mt-0.5 text-sm tabular-nums ${
              apertado.balance < 0 ? "text-[#9d2f26]" : "text-[#3f3326]"
            }`}
          >
            {formatEur(apertado.balance)}
          </dd>
          <dd className="text-[10px] text-[#80704f]">{apertado.label}</dd>
        </div>
      </dl>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <ul className="space-y-3">
          {CAMPOS.map(campo => {
            const valor = assumptions[campo.id] as number;
            const original = DEFAULT_ASSUMPTIONS[campo.id] as number;
            const mensal =
              campo.id === "rentGrowth"
                ? assumptions.rent2026
                : campo.id === "costGrowth"
                  ? assumptions.variableCosts
                  : valor;
            const taxa =
              campo.tipo === "taxa"
                ? valor
                : campo.id === "rent2026"
                  ? assumptions.rentGrowth
                  : assumptions.costGrowth;

            return (
              <li key={campo.id}>
                <label className="flex items-baseline justify-between gap-3 text-[11px] text-[#5f4f36]">
                  <span>
                    {campo.label}
                    {valor !== original && (
                      <span className="ml-1.5 font-mono text-[10px] text-[#9a6b1f]">
                        era{" "}
                        {campo.tipo === "taxa"
                          ? `${(original * 100).toFixed(1).replace(".", ",")}%`
                          : formatEur(original)}
                      </span>
                    )}
                  </span>
                  <span className="flex items-baseline gap-1">
                    <input
                      value={
                        campo.tipo === "taxa"
                          ? (valor * 100).toFixed(1).replace(".", ",")
                          : String(valor)
                      }
                      onChange={event => {
                        const n = Number.parseFloat(
                          event.target.value.replace(",", ".")
                        );
                        if (!Number.isFinite(n) || n < 0) return;
                        setAssumption(
                          campo.id,
                          (campo.tipo === "taxa" ? n / 100 : n) as never
                        );
                      }}
                      inputMode="decimal"
                      className="w-20 border border-[#bda985] bg-[#f2e8d2] px-2 py-1 text-right text-xs tabular-nums text-[#3f3326]"
                    />
                    <span className="font-mono text-[10px] text-[#80704f]">
                      {campo.tipo === "taxa" ? "%" : "€"}
                    </span>
                  </span>
                </label>
                <p className="mt-0.5 text-[10px] leading-relaxed text-[#80704f]">
                  {campo.nota} Em cinco anos:{" "}
                  <b className="text-[#5f4f36]">
                    {formatEur(cincoAnos(mensal, taxa))}
                  </b>
                  .
                </p>
              </li>
            );
          })}
        </ul>

        {mudado && (
          <button
            type="button"
            onClick={() =>
              CAMPOS.forEach(c =>
                setAssumption(c.id, DEFAULT_ASSUMPTIONS[c.id] as never)
              )
            }
            className="mt-4 w-full border border-[#9a855c] px-3 py-1.5 font-mono text-xs text-[#3f3326] hover:bg-[#d6c49c]"
          >
            Repor os valores do plano
          </button>
        )}

        <p className="mt-5 border-t border-[#d4c3a1] pt-3 text-[10px] leading-relaxed text-[#80704f]">
          Isto muda o plano inteiro, e não só esta página: o livro-razão do
          banco, os caminhos e o mês mais apertado passam todos a contar com
          estes fixos.
        </p>
      </div>
    </div>
  );
}
