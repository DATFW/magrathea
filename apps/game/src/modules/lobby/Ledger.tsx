import { useMemo, useState } from "react";
import { usePlan } from "@/modules/finance/PlanContext";
import { TIMELINE } from "@shared/finance/defaults";
import { formatEur } from "@shared/finance/format";

/**
 * O livro-razão do banco.
 *
 * É o painel que o banco abre, e é o primeiro sítio onde o lobby **faz**
 * alguma coisa em vez de só se andar lá dentro. O conteúdo vem do mesmo motor
 * que as páginas usam — `usePlan()` — por isso os números aqui são os mesmos
 * números, sem segunda fonte.
 *
 * Uma tabela, de propósito — e agora numa página de livro-razão em vez de um
 * modal escuro, que é a diferença entre a tabela pertencer ao sítio onde foi
 * aberta e ser a aplicação antiga com um jogo pintado à volta.
 *
 * Responde «quanto foi exactamente em Novembro?», e para isso nada bate uma
 * grelha com os números alinhados. A pergunta «como está o plano?» é outra, e
 * é respondida na aba do conselho, ao lado desta — não na fachada. A estante
 * dos 66 frascos foi tentada duas vezes, retirada duas vezes, e a terceira
 * foi recusada de propósito: a matemática dela saiu do `village.ts`, que
 * explica porquê. Os números do plano vêem-se **entrando no banco**.
 */
/**
 * Meses, anos, ou a linha do tempo.
 *
 * Três vistas do **mesmo** plano, e é por isso que são um botão e não três
 * abas: «quanto foi exactamente em Novembro?», «como corre cada ano?» e
 * «quando é que as coisas acontecem?» são perguntas sobre a mesma coisa, feitas
 * de ângulos diferentes. A vista dos anos e a linha do tempo vinham da página
 * `Panorama`; estavam separadas dos meses por nada.
 */
type Vista = "meses" | "anos" | "tempo";

const VISTAS: { id: Vista; label: string }[] = [
  { id: "meses", label: "mês a mês" },
  { id: "anos", label: "ano a ano" },
  { id: "tempo", label: "linha do tempo" },
];

const TOM: Record<string, string> = {
  ok: "border-[#4a7f5e]",
  warn: "border-[#8a6a2a]",
  danger: "border-[#9d2f26]",
};

export default function Ledger() {
  const { cashflow, overriddenMonths } = usePlan();
  const [vista, setVista] = useState<Vista>("meses");

  const resumo = useMemo(() => {
    const meses = cashflow.months;
    const ultimo = meses[meses.length - 1];

    let apertado = meses[0];
    for (const mes of meses) {
      if (mes.balance < apertado.balance) apertado = mes;
    }

    return {
      ultimo,
      apertado,
      poupanca: meses.reduce((total, mes) => total + mes.savings, 0),
    };
  }, [cashflow]);

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-[#bda985] px-4 py-3">
        <h2 className="font-[var(--pixel-font)] text-sm text-[#4a3012]">
          Livro-razão
        </h2>
        <p className="mt-1 text-xs text-[#6b5a40]">
          Jul 2026 → Dez 2031 · {overriddenMonths} meses ajustados
        </p>
      </header>

      <nav className="flex gap-1 border-b border-[#cdba96] bg-[#ddcca6] px-2 py-1.5">
        {VISTAS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => setVista(id)}
            className={`border px-2.5 py-1 font-mono text-[10px] ${
              vista === id
                ? "border-[#8a6a2a] bg-[#cdb98f] text-[#3f3326]"
                : "border-transparent text-[#786849] hover:text-[#55462f]"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      <dl className="grid grid-cols-3 gap-px border-b border-[#cdba96] bg-[#d6c49c]">
        {[
          [
            "Saldo final",
            formatEur(resumo.ultimo.balance),
            resumo.ultimo.label,
          ],
          [
            "Mês mais apertado",
            formatEur(resumo.apertado.balance),
            resumo.apertado.label,
          ],
          ["Poupança total", formatEur(resumo.poupanca), "66 meses"],
        ].map(([rotulo, valor, nota]) => (
          <div key={rotulo} className="bg-[#e4d6b7] px-3 py-2">
            <dt className="text-[10px] uppercase tracking-wide text-[#786849]">
              {rotulo}
            </dt>
            <dd className="mt-0.5 text-sm text-[#3f3326]">{valor}</dd>
            <dd className="text-[10px] text-[#80704f]">{nota}</dd>
          </div>
        ))}
      </dl>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {vista === "anos" && (
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-[#e3d4b4] text-[#786849]">
              <tr>
                <th className="px-3 py-1.5 text-left font-normal">Ano</th>
                <th className="px-3 py-1.5 text-right font-normal">Poupado</th>
                <th className="px-3 py-1.5 text-right font-normal">
                  Saldo no fim
                </th>
                <th className="px-3 py-1.5 text-right font-normal">
                  Património
                </th>
              </tr>
            </thead>
            <tbody>
              {cashflow.years.map(ano => (
                <tr key={ano.year} className="odd:bg-[#00000006]">
                  <td className="px-3 py-1 text-[#55462f]">
                    {ano.year}
                    {ano.monthCount < 12 && (
                      <span className="ml-1.5 text-[9px] text-[#8a7a5a]">
                        {ano.monthCount} meses
                      </span>
                    )}
                    {ano.hasOverride && (
                      <span
                        className="ml-1.5 text-[9px] text-[#8a6a2a]"
                        title="Algum mês deste ano tem ajuste manual"
                      >
                        ajustado
                      </span>
                    )}
                  </td>
                  <td
                    className={`px-3 py-1 text-right tabular-nums ${
                      ano.savings < 0 ? "text-[#9d2f26]" : "text-[#55462f]"
                    }`}
                  >
                    {ano.savings >= 0 ? "+" : ""}
                    {formatEur(ano.savings)}
                  </td>
                  <td
                    className={`px-3 py-1 text-right tabular-nums ${
                      ano.endBalance < 0 ? "text-[#9d2f26]" : "text-[#55462f]"
                    }`}
                  >
                    {formatEur(ano.endBalance)}
                  </td>
                  <td className="px-3 py-1 text-right tabular-nums text-[#3f3326]">
                    {formatEur(ano.netWorth)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {vista === "tempo" && (
          <ol className="space-y-2 px-4 py-3">
            {TIMELINE.map(marco => (
              <li
                key={marco.when}
                className={`border-l-2 pl-3 ${TOM[marco.tone] ?? "border-[#c6b28d]"}`}
              >
                <p className="font-mono text-[10px] uppercase tracking-wide text-[#786849]">
                  {marco.when}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#55462f]">
                  {marco.what}
                </p>
              </li>
            ))}
          </ol>
        )}

        <table
          className={`w-full text-xs ${vista === "meses" ? "" : "hidden"}`}
        >
          <thead className="sticky top-0 bg-[#e3d4b4] text-[#786849]">
            <tr>
              <th className="px-3 py-1.5 text-left font-normal">Mês</th>
              <th className="px-3 py-1.5 text-right font-normal">No mês</th>
              <th className="px-3 py-1.5 text-right font-normal">Saldo</th>
            </tr>
          </thead>
          <tbody>
            {cashflow.months.map(mes => {
              const apertado = mes.month === resumo.apertado.month;

              return (
                <tr
                  key={mes.month}
                  className={
                    apertado
                      ? "bg-[#e6c9b8] text-[#8d2b22]"
                      : "text-[#55462f] odd:bg-[#00000006]"
                  }
                >
                  <td className="px-3 py-1">
                    {mes.label}
                    {mes.reconciled && (
                      <span
                        className="ml-1.5 text-[9px] text-[#8a6a2a]"
                        title="Saldo fixado pelo extrato"
                      >
                        extrato
                      </span>
                    )}
                  </td>
                  <td
                    className={`px-3 py-1 text-right tabular-nums ${
                      mes.savings < 0 ? "text-[#9d2f26]" : ""
                    }`}
                  >
                    {mes.savings >= 0 ? "+" : ""}
                    {formatEur(mes.savings)}
                  </td>
                  <td className="px-3 py-1 text-right tabular-nums">
                    {formatEur(mes.balance)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
