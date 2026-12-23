import { useMemo, useState } from "react";
import { usePlan } from "@/modules/finance/PlanContext";
import { ACTUAL_BALANCES } from "@shared/finance/defaults";
import { formatEur } from "@shared/finance/format";
import { openDecisions } from "@shared/finance/scenarioTree";
import {
  costOfChoosing,
  foldScenarios,
  leavesOf,
  rankScenarios,
  type ScenarioOutcome,
} from "@shared/finance/scenarios";

/**
 * Os cenários, dentro do banco.
 *
 * É a última das onze páginas antigas que faltava ter sítio no mundo, e com
 * ela a lista pode começar a encolher — era essa a condição que a ADR-009
 * fixou: apagar primeiro deixava o projeto sem nada que corra.
 *
 * O motor é o mesmo de `shared/finance/scenarios.ts`. O que este painel
 * acrescenta ao que a página fazia é **a pergunta certa em cima**: não «este
 * ramo dá 98.455 €», mas «escolher este em vez do melhor custa 7.100 €». Um
 * número absoluto não decide nada; a diferença decide.
 *
 * A ordenação é financeira e nada mais — primeiro os que se sustentam, depois
 * os que furam. Um ramo com saldo negativo precisa de dinheiro emprestado que
 * não está no cenário, por isso o seu património final não é comparável.
 */
export default function Scenarios() {
  const { assumptions, strategies } = usePlan();
  const [escolhido, setEscolhido] = useState<string | null>(null);

  const ordenados = useMemo(() => {
    // As alavancas valem em todos os ramos: entram pelo fold, que é por onde
    // também chegam os lançamentos que elas fazem, e não só os pressupostos.
    // A árvore é construída a partir do plano: os montantes e os meses das
    // perguntas saem dos pressupostos, não de uma lista escrita à mão.
    const arvore = openDecisions(assumptions);
    const dobrados = foldScenarios(arvore, assumptions, {
      balances: ACTUAL_BALANCES,
      strategies,
    });
    const folhas = leavesOf(arvore)
      .map(no => dobrados.get(no.id))
      .filter((o): o is ScenarioOutcome => o !== undefined);
    return rankScenarios(folhas);
  }, [assumptions, strategies]);

  const melhor = ordenados[0];
  const activo =
    ordenados.find(o => o.node.id === escolhido) ?? melhor ?? null;

  const custo = useMemo(
    () => (activo ? costOfChoosing(activo, ordenados) : 0),
    [activo, ordenados]
  );

  if (!activo) {
    return (
      <p className="p-4 text-xs text-[#6b5a40]">
        Não há cenários para comparar.
      </p>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-[#bda985] px-4 py-3">
        <h2 className="font-[var(--pixel-font)] text-sm text-[#4a3012]">
          Os caminhos
        </h2>
        <p className="mt-1 text-xs text-[#6b5a40]">
          {ordenados.length} finais possíveis, ordenados pelo dinheiro
        </p>
      </header>

      <dl className="grid grid-cols-3 gap-px border-b border-[#cdba96] bg-[#d6c49c]">
        {[
          ["Custo de escolher este", custo > 0 ? `−${formatEur(custo)}` : "é o melhor"],
          ["Mês mais apertado", formatEur(activo.metrics.lowestBalance)],
          ["Património em Dez/2031", formatEur(activo.metrics.finalNetWorth)],
        ].map(([rotulo, valor]) => (
          <div key={rotulo} className="bg-[#e4d6b7] px-3 py-2">
            <dt className="text-[10px] uppercase tracking-wide text-[#786849]">
              {rotulo}
            </dt>
            <dd
              className={`mt-0.5 text-sm tabular-nums ${
                rotulo.startsWith("Custo") && custo > 0
                  ? "text-[#9d2f26]"
                  : "text-[#3f3326]"
              }`}
            >
              {valor}
            </dd>
          </div>
        ))}
      </dl>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <ol className="space-y-1.5">
          {ordenados.map((outcome, posicao) => {
            const seleccionado = outcome.node.id === activo.node.id;

            return (
              <li key={outcome.node.id}>
                <button
                  type="button"
                  onClick={() => setEscolhido(outcome.node.id)}
                  className={`w-full border px-3 py-2 text-left ${
                    seleccionado
                      ? "border-[#8a6a2a] bg-[#cdb98f]"
                      : "border-[#c6b28d] hover:bg-[#ddcca6]"
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-xs text-[#3f3326]">
                      <span className="mr-2 text-[#8a7a5a]">{posicao + 1}.</span>
                      {outcome.decisions.join(" · ") || "sem decisões"}
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-[#3f3326]">
                      {formatEur(outcome.metrics.finalNetWorth)}
                    </span>
                  </div>

                  <p className="mt-1 text-[10px] tabular-nums text-[#6b5a40]">
                    mínimo {formatEur(outcome.metrics.lowestBalance)} em{" "}
                    {outcome.metrics.lowestBalanceLabel}
                    {!outcome.feasible && (
                      <span className="ml-2 text-[#9d2f26]">
                        {outcome.metrics.monthsNegative} meses negativos
                      </span>
                    )}
                    {!outcome.simulable && (
                      <span
                        className="ml-2 text-[#9d2f26]"
                        title="Uma decisão deste ramo cai num mês já fechado pelo extrato"
                      >
                        já não se decide
                      </span>
                    )}
                  </p>
                </button>
              </li>
            );
          })}
        </ol>

        <p className="mt-5 border-t border-[#d4c3a1] pt-3 text-[10px] leading-relaxed text-[#80704f]">
          Primeiro os que se sustentam, depois os que furam. Um ramo com saldo
          negativo precisa de dinheiro que não está no cenário, por isso o seu
          património final não é comparável com o de um ramo que se paga
          sozinho.
        </p>
      </div>
    </div>
  );
}
