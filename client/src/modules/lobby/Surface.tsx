import { useMemo, useState } from "react";
import { usePlan } from "@/modules/finance/PlanContext";
import { ACTUAL_BALANCES } from "@shared/finance/defaults";
import { formatEur } from "@shared/finance/format";
import { COMPARISON_PRICES } from "@shared/finance/defaults";
import { solveMaxRent } from "@shared/finance/move";
import { buildSurface } from "@shared/finance/surface";

/**
 * A superfície de sensibilidade, dentro do banco.
 *
 * Duas entradas — quanto pagas de aluguel, quanto pedes emprestado — e uma
 * saída: o saldo mínimo dos 66 meses. É a última das onze páginas antigas a
 * ganhar sítio no mundo.
 *
 * **A linha de equilíbrio é o assunto, não a grelha.** A grelha mostra tudo e
 * não diz nada; a linha onde a superfície corta o zero responde à pergunta que
 * se faz de facto — «com este aluguel, de quanto preciso para não furar?». Por
 * isso ela está destacada e a grelha é o fundo.
 *
 * Uma tabela de cores e não um gráfico 3D: a superfície tem duas entradas e um
 * valor, que é exactamente a forma de uma grelha. Um relevo tridimensional
 * dentro de um painel seria bonito e ilegível — e já há um mundo 3D à volta
 * deste papel para quem quiser relevo.
 */
export default function Surface() {
  const { assumptions, strategies } = usePlan();
  const [alvo, setAlvo] = useState<{ rent: number; loan: number } | null>(null);

  const superficie = useMemo(
    // As alavancas vão pelo caminho que o motor já tinha para elas
    // (`SurfaceOptions.strategies`), em vez dos pressupostos já aplicados: é
    // ele que também traz os lançamentos de cada alavanca, e não só os patches.
    () =>
      buildSurface(assumptions, {
        balances: ACTUAL_BALANCES,
        strategies,
      }),
    [assumptions, strategies]
  );

  /**
   * O aluguel mais alto que ainda deixa comprar casa dentro do horizonte.
   *
   * Vem da página `Mudanca`, e é o único número dela que decide alguma coisa:
   * a tabela de níveis de aluguel que ela mostrava é esta grelha, dita de
   * outra maneira. Isto é o tecto.
   */
  const tecto = useMemo(
    () =>
      solveMaxRent(assumptions, COMPARISON_PRICES[0], 50, 2000, ACTUAL_BALANCES),
    [assumptions]
  );

  const ponto = useMemo(() => {
    if (!alvo) return null;
    const linha = superficie.rents.values.indexOf(alvo.rent);
    const coluna = superficie.loans.values.indexOf(alvo.loan);
    return superficie.grid[linha]?.[coluna] ?? null;
  }, [alvo, superficie]);

  /** Verde onde sobra, vermelho onde fura. O zero é a fronteira. */
  function cor(lowest: number): string {
    if (lowest >= 2000) return "#7fa36a";
    if (lowest >= 500) return "#a8b878";
    if (lowest >= 0) return "#d8c98a";
    if (lowest >= -1500) return "#d9a173";
    return "#b9674f";
  }

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-[#bda985] px-4 py-3">
        <h2 className="font-[var(--pixel-font)] text-sm text-[#4a3012]">
          Aluguel contra empréstimo
        </h2>
        <p className="mt-1 text-xs text-[#6b5a40]">
          O que fica no mês mais apertado, para cada par
        </p>
        <p className="mt-1.5 text-xs text-[#3f3326]">
          Aluguel máximo que ainda deixa comprar a casa de{" "}
          {formatEur(COMPARISON_PRICES[0])} dentro do horizonte:{" "}
          <strong className="tabular-nums">
            {tecto === null ? "nenhum nível chega" : `${formatEur(tecto)}/mês`}
          </strong>
        </p>
      </header>

      {ponto && alvo && (
        <dl className="grid grid-cols-3 gap-px border-b border-[#cdba96] bg-[#d6c49c]">
          {[
            ["Aluguel", formatEur(alvo.rent)],
            ["Empréstimo", formatEur(alvo.loan)],
            [
              "Mês mais apertado",
              formatEur(ponto.lowestBalance),
            ],
          ].map(([rotulo, valor]) => (
            <div key={rotulo} className="bg-[#e4d6b7] px-3 py-2">
              <dt className="text-[10px] uppercase tracking-wide text-[#786849]">
                {rotulo}
              </dt>
              <dd
                className={`mt-0.5 text-sm tabular-nums ${
                  rotulo.startsWith("Mês") && ponto.lowestBalance < 0
                    ? "text-[#9d2f26]"
                    : "text-[#3f3326]"
                }`}
              >
                {valor}
              </dd>
            </div>
          ))}
        </dl>
      )}

      <div className="min-h-0 flex-1 overflow-auto px-4 py-3">
        <h3 className="text-[11px] uppercase tracking-wide text-[#786849]">
          Quanto é preciso pedir, para cada aluguel
        </h3>
        <ul className="mt-1.5 mb-4 space-y-0.5">
          {superficie.breakEven.map(linha => (
            <li
              key={linha.rent}
              className="flex items-baseline justify-between border-b border-[#d4c3a1] py-0.5 text-xs"
            >
              <span className="tabular-nums text-[#55462f]">
                {formatEur(linha.rent)} / mês
              </span>
              <span
                className={`tabular-nums ${
                  linha.loan === null ? "text-[#9d2f26]" : "text-[#3f3326]"
                }`}
              >
                {linha.loan === null
                  ? "nem o tecto da grelha chega"
                  : linha.loan === 0
                    ? "não precisa de empréstimo"
                    : formatEur(linha.loan)}
              </span>
            </li>
          ))}
        </ul>

        <h3 className="text-[11px] uppercase tracking-wide text-[#786849]">
          A grelha
        </h3>
        <table className="mt-1.5 w-full border-collapse text-[9px]">
          <thead>
            <tr>
              <th className="sticky left-0 bg-[#e9dcc0] px-1 text-left font-normal text-[#786849]">
                €/mês
              </th>
              {superficie.loans.values.map(loan => (
                <th
                  key={loan}
                  className="px-0.5 font-normal tabular-nums text-[#786849]"
                >
                  {loan / 1000}k
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {superficie.rents.values.map((rent, linha) => (
              <tr key={rent}>
                <td className="sticky left-0 bg-[#e9dcc0] px-1 tabular-nums text-[#55462f]">
                  {rent}
                </td>
                {superficie.loans.values.map((loan, coluna) => {
                  const celula = superficie.grid[linha][coluna];
                  const escolhida = alvo?.rent === rent && alvo?.loan === loan;

                  return (
                    <td key={loan} className="p-0">
                      <button
                        type="button"
                        onClick={() => setAlvo({ rent, loan })}
                        title={`${formatEur(rent)} e ${formatEur(loan)}: mínimo ${formatEur(celula.lowestBalance)}`}
                        aria-label={`aluguel ${rent}, empréstimo ${loan}`}
                        className={`block h-4 w-full ${
                          escolhida ? "ring-2 ring-[#3f3326]" : ""
                        }`}
                        style={{ backgroundColor: cor(celula.lowestBalance) }}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>

        <p className="mt-4 border-t border-[#d4c3a1] pt-3 text-[10px] leading-relaxed text-[#80704f]">
          Cada célula é o saldo do mês mais apertado dos 66. O tom quente é
          onde o plano fura. A lista em cima é a mesma informação dita pela
          pergunta que se faz de facto — e é por isso que vem primeiro.
        </p>
      </div>
    </div>
  );
}
