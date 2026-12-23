import { useMemo, useState } from "react";
import { usePlan } from "@/modules/finance/PlanContext";
import { formatEur } from "@shared/finance/format";
import { mesDoPlano } from "@shared/finance/sombra";
import {
  CATALOGO,
  pecasCompradas,
  registarCompra,
  TIPO_LABELS,
  type Peca,
  type Tipo,
} from "@/modules/wardrobe/guardaRoupa";

/**
 * A loja de roupa — o mercado com outro inventário.
 *
 * O que a faz ser parte da simulação em vez de um menu de aparência é uma
 * linha: comprar lança `addEntry(mês, rótulo, −preço)`. A partir daí a peça é
 * uma despesa como outra qualquer, aparece no livro-razão e mexe no mês mais
 * apertado — e é isso que se vê aqui ao lado antes de se clicar.
 *
 * **Uma peça que não se compra não se veste.** O guarda-roupa guarda o que
 * está pago e o selector da vila só mostra isso; o resto aparece lá com um
 * cadeado e o preço.
 */
export default function Clothes() {
  const { cashflow, addEntry } = usePlan();

  const [mes, setMes] = useState(() => {
    // O mês de hoje, que é onde um gasto de hoje cai. O primeiro mês ainda não
    // reconciliado parecia o certo e não era: o extrato só fixa Ago e Nov/2026,
    // por isso «o primeiro em aberto» é Jul/2026 — um mês que já passou.
    const agora = mesDoPlano(new Date());
    if (agora) return agora;
    const aberto = cashflow.months.find(m => !m.reconciled);
    return aberto?.month ?? 1;
  });
  // O estado local existe para a lista se repintar depois da compra: o que
  // está pago vive no `localStorage` e não avisa o React quando muda.
  const [compradas, setCompradas] = useState<string[]>(() => pecasCompradas());

  const apertado = cashflow.lowestBalance;
  const escolhido = cashflow.months.find(m => m.month === mes);

  // Agrupadas por tipo, pela ordem em que os tipos aparecem no catálogo — o
  // catálogo é que manda na ordem da montra.
  const porTipo = useMemo(() => {
    const tipos: Tipo[] = [];
    for (const peca of CATALOGO) {
      if (tipos.indexOf(peca.tipo) < 0) tipos.push(peca.tipo);
    }
    return tipos.map(tipo => ({
      tipo,
      pecas: CATALOGO.filter(p => p.tipo === tipo),
    }));
  }, []);

  function comprar(peca: Peca): void {
    if (!registarCompra(peca.id)) return;
    // Negativo, pela mesma razão do mercado: no motor uma entrada é um
    // lançamento com sinal, e uma compra é dinheiro que sai.
    if (peca.preco > 0) addEntry(mes, peca.rotulo, -peca.preco);
    setCompradas(pecasCompradas());
  }

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-[#bda985] px-4 py-3">
        <h2 className="font-[var(--pixel-font)] text-sm text-[#4a3012]">
          A loja de roupa
        </h2>
        <p className="mt-1 text-xs text-[#6b5a40]">
          O que compras aqui veste-se na vila — e sai do plano.
        </p>
      </header>

      <dl className="grid grid-cols-2 gap-px border-b border-[#cdba96] bg-[#d6c49c]">
        <div className="bg-[#e4d6b7] px-3 py-2">
          <dt className="text-[10px] uppercase tracking-wide text-[#786849]">
            Mês mais apertado
          </dt>
          <dd className="font-mono text-sm text-[#4a3012]">
            {apertado.label} · {formatEur(apertado.balance)}
          </dd>
        </div>
        <div className="bg-[#e4d6b7] px-3 py-2">
          <dt className="text-[10px] uppercase tracking-wide text-[#786849]">
            Lançar em
          </dt>
          <dd>
            <select
              value={mes}
              onChange={e => setMes(Number(e.target.value))}
              className="w-full bg-transparent font-mono text-sm text-[#4a3012] outline-none"
            >
              {cashflow.months.map(m => (
                <option key={m.month} value={m.month}>
                  {m.label}
                  {m.reconciled ? " (fechado)" : ""}
                </option>
              ))}
            </select>
          </dd>
        </div>
      </dl>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {porTipo.map(({ tipo, pecas }) => (
          <section key={tipo} className="mb-4 last:mb-0">
            <h3 className="mb-1.5 text-[10px] uppercase tracking-wide text-[#786849]">
              {TIPO_LABELS[tipo]}
            </h3>
            <ul className="space-y-1">
              {pecas.map(peca => {
                const paga = compradas.includes(peca.id);
                return (
                  <li
                    key={peca.id}
                    className="flex items-center justify-between gap-3 border border-[#cdba96] bg-[#e4d6b7] px-3 py-2"
                  >
                    <span className="text-sm text-[#4a3012]">{peca.label}</span>
                    {paga ? (
                      <span className="font-mono text-xs text-[#6b5a40]">
                        {peca.preco > 0 ? "comprado" : "já é teu"}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => comprar(peca)}
                        className="border-2 border-[#4a3726] bg-[#c9b58c] px-3 py-1 font-mono text-xs text-[#3f3326] hover:bg-[#d6c49c]"
                      >
                        {formatEur(peca.preco)}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <footer className="border-t border-[#cdba96] bg-[#ddcca6] px-4 py-2">
        <p className="font-mono text-[10px] text-[#6b5a40]">
          {escolhido
            ? `O que comprares sai em ${escolhido.label}, e vê-se no livro-razão.`
            : "Escolhe o mês do lançamento."}
        </p>
      </footer>
    </div>
  );
}
