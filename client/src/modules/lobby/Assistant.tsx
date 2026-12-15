import { useMemo, useState } from "react";
import { usePlan } from "@/modules/finance/PlanContext";
import { ACTUAL_BALANCES } from "@shared/finance/defaults";
import { formatEur } from "@shared/finance/format";
import { describeStrategies } from "@shared/finance/strategies";
import {
  choicesBefore,
  DECISION_STEPS,
  outcomeFor,
  previewOptions,
  type WizardChoice,
} from "@shared/finance/wizard";

/**
 * O assistente de decisão, dentro do banco.
 *
 * Uma pergunta de cada vez, com o efeito ao lado de cada opção. É a forma que
 * substituiu a árvore de dezoito combinações, que mostrava tudo e não dizia por
 * onde começar.
 *
 * O motor é o mesmo de `shared/finance/wizard.ts` que a página usa. O que muda
 * é onde se abre — e é essa a diferença entre o banco substituir as páginas e
 * apenas as duplicar.
 */
/**
 * As alavancas vão **por dentro** do fold, e não como pressupostos já
 * alterados.
 *
 * É a diferença entre as alavancas funcionarem e meia funcionarem: uma
 * estratégia pode agir mudando pressupostos (`patch`) ou lançando movimentos
 * (`entries`), e quem recebe só os pressupostos perde as segundas em silêncio.
 * O empréstimo brasileiro é das segundas — ligá-lo não mudava número nenhum
 * aqui, e nada falhava.
 */
function optsFor(strategies: string[]) {
  return { balances: ACTUAL_BALANCES, strategies };
}

function Delta({ value }: { value: number }) {
  if (Math.abs(value) < 1) {
    return <span className="text-[10px] text-[#8a7a5a]">não muda</span>;
  }

  const positivo = value > 0;
  return (
    <span
      className={`text-[10px] tabular-nums ${
        positivo ? "text-[#2f6b45]" : "text-[#9d2f26]"
      }`}
    >
      {positivo ? "+" : ""}
      {formatEur(value)}
    </span>
  );
}

export default function Assistant() {
  const { assumptions, strategies, toggleStrategy, clearStrategies } =
    usePlan();
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<WizardChoice[]>([]);

  const finished = index >= DECISION_STEPS.length;
  const step = DECISION_STEPS[index];

  /** As escolhas que valem neste passo: as anteriores, nunca as posteriores. */
  const upstream = useMemo(() => choicesBefore(chosen, index), [chosen, index]);

  const opts = useMemo(() => optsFor(strategies), [strategies]);

  const before = useMemo(
    () => outcomeFor(assumptions, upstream, opts),
    [assumptions, upstream, opts]
  );

  const previews = useMemo(
    () => (step ? previewOptions(assumptions, upstream, step, opts) : []),
    [assumptions, upstream, step, opts]
  );

  const final = useMemo(
    () => outcomeFor(assumptions, chosen, opts),
    [assumptions, chosen, opts]
  );

  const current = finished ? final : before;
  const selectedId = chosen.find(c => c.stepId === step?.id)?.optionId;

  function choose(optionId: string): void {
    if (!step) return;
    // Mudar de ideias descarta as escolhas seguintes: foram tomadas a responder
    // a outro estado do plano, e mantê-las mostraria números que já não valem.
    setChosen([...upstream, { stepId: step.id, optionId }]);
    setIndex(index + 1);
  }

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-[#bda985] px-4 py-3">
        <h2 className="font-[var(--pixel-font)] text-sm text-[#4a3012]">
          O banqueiro pergunta
        </h2>
        <p className="mt-1 text-xs text-[#6b5a40]">
          {finished
            ? "Está tudo respondido."
            : `Decisão ${index + 1} de ${DECISION_STEPS.length}`}
        </p>
      </header>

      <dl className="grid grid-cols-3 gap-px border-b border-[#cdba96] bg-[#d6c49c]">
        {[
          ["Mês mais apertado", formatEur(current.metrics.lowestBalance)],
          ["Meses negativos", String(current.metrics.monthsNegative)],
          ["Património final", formatEur(current.metrics.finalNetWorth)],
        ].map(([rotulo, valor]) => (
          <div key={rotulo} className="bg-[#e4d6b7] px-3 py-2">
            <dt className="text-[10px] uppercase tracking-wide text-[#786849]">
              {rotulo}
            </dt>
            <dd className="mt-0.5 text-sm tabular-nums text-[#3f3326]">
              {valor}
            </dd>
          </div>
        ))}
      </dl>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {finished ? (
          <div className="space-y-3">
            <p className="text-xs text-[#55462f]">
              {current.feasible
                ? "O plano fecha sozinho: nenhum mês fica negativo."
                : `O plano não fecha: ${current.metrics.monthsNegative} meses ficam negativos.`}
            </p>
            <ol className="space-y-1.5">
              {current.decisions.map((decisao, i) => (
                <li
                  key={decisao}
                  className="border-l-2 border-[#a08b61] pl-3 text-xs text-[#55462f]"
                >
                  <span className="mr-2 text-[#80704f]">{i + 1}.</span>
                  {decisao}
                </li>
              ))}
            </ol>
            <button
              type="button"
              onClick={() => {
                setChosen([]);
                setIndex(0);
              }}
              className="border border-[#9a855c] px-3 py-1 font-mono text-xs text-[#3f3326] hover:bg-[#d6c49c]"
            >
              Recomeçar
            </button>
          </div>
        ) : (
          <>
            <h3 className="text-sm text-[#3f3326]">
              {step.question(assumptions)}
            </h3>
            {step.help && (
              <p className="mt-1 text-[11px] leading-relaxed text-[#6f5e44]">
                {step.help(assumptions)}
              </p>
            )}

            <ul className="mt-3 space-y-2">
              {previews.map(({ option, outcome, isBest }) => (
                <li key={option.id}>
                  <button
                    type="button"
                    onClick={() => choose(option.id)}
                    className={`w-full border px-3 py-2 text-left transition-colors ${
                      selectedId === option.id
                        ? "border-[#7a5a1e] bg-[#cdb98f]"
                        : "border-[#c6b28d] hover:border-[#9a855c] hover:bg-[#ddcca6]"
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-xs text-[#3f3326]">
                        {option.label(assumptions)}
                        {isBest && (
                          <span className="ml-2 border border-[#4a7f5e] px-1 text-[9px] text-[#2f6b45]">
                            melhor
                          </span>
                        )}
                      </span>
                      <Delta value={outcome.metrics.lowestVsParent ?? 0} />
                    </div>
                    {option.note && (
                      <p className="mt-1 text-[10px] text-[#786849]">
                        {option.note(assumptions)}
                      </p>
                    )}
                    <p className="mt-1 text-[10px] tabular-nums text-[#6b5a40]">
                      mínimo {formatEur(outcome.metrics.lowestBalance)}
                      {!outcome.feasible && (
                        <span className="ml-2 text-[#9d2f26]">
                          {outcome.metrics.monthsNegative} meses negativos
                        </span>
                      )}
                    </p>
                  </button>
                </li>
              ))}
            </ul>

            {index > 0 && (
              <button
                type="button"
                onClick={() => setIndex(index - 1)}
                className="mt-3 font-mono text-[11px] text-[#786849] hover:text-[#3f3326]"
              >
                ← voltar
              </button>
            )}
          </>
        )}

        {/*
          As alavancas.
          
          Ficam no conselho e não numa aba própria porque são a outra metade da
          mesma conversa: o assistente pergunta pelas decisões de **sequência**
          («quando sai o dinheiro?»), e estas são os ajustes **permanentes** que
          valem em todos os meses. Separá-las em dois sítios obrigava a
          atravessar o painel para responder a uma pergunta só.

          O que mudou com elas: estavam em estado local da página antiga, por
          isso ligá-las mudava os números daquela página e de mais nada. Agora
          movem o livro-razão, os caminhos e a superfície — porque movem o plano.
        */}
        <section className="mt-6 border-t border-[#c6b28d] pt-4">
          <div className="flex items-baseline justify-between">
            <h3 className="text-[11px] uppercase tracking-wide text-[#786849]">
              As alavancas
            </h3>
            {strategies.length > 0 && (
              <button
                type="button"
                onClick={clearStrategies}
                className="font-mono text-[10px] text-[#8a7a5a] hover:text-[#9d2f26]"
              >
                desligar todas
              </button>
            )}
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-[#80704f]">
            Ajustes permanentes ao plano. Nenhuma é grátis — a contrapartida
            está escrita em cada uma.
          </p>

          <ul className="mt-2 space-y-1.5">
            {describeStrategies(assumptions).map(alavanca => {
              const ligada = strategies.includes(alavanca.id);

              return (
                <li key={alavanca.id}>
                  <button
                    type="button"
                    onClick={() => toggleStrategy(alavanca.id)}
                    aria-pressed={ligada}
                    className={`w-full border px-3 py-2 text-left ${
                      ligada
                        ? "border-[#8a6a2a] bg-[#cdb98f]"
                        : "border-[#c6b28d] hover:bg-[#ddcca6]"
                    }`}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="text-xs text-[#3f3326]">
                        {alavanca.label}
                      </span>
                      <span className="shrink-0 font-mono text-[9px] text-[#786849]">
                        {ligada ? "ligada" : "desligada"}
                      </span>
                    </span>
                    <span className="mt-1 block text-[10px] text-[#6b5a40]">
                      {alavanca.description}
                    </span>
                    <span className="mt-0.5 block text-[10px] text-[#9d2f26]">
                      {alavanca.tradeoff}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
