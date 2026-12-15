import { useMemo, useState } from "react";
import { usePlan } from "@/modules/finance/PlanContext";
import { formatEur } from "@shared/finance/format";
import { mesDoPlano } from "@shared/finance/sombra";

/**
 * O mercado — os custos adicionais.
 *
 * A barraca era o financeiro e fazia-o mal. Passa a ser **onde se simula o
 * gasto do mês**: lançar uma despesa num mês do plano e ver o efeito antes de
 * a fazer na vida real.
 *
 * O mecanismo já existia no motor desde o início — `addEntry(mês, rótulo,
 * valor)` — e nunca teve forma no mundo. Era uma caixa de texto numa página
 * entre onze.
 *
 * O que este painel acrescenta ao que a página fazia é a **consequência à
 * vista**: lançar €300 em Março mostra logo o que isso faz ao mês mais
 * apertado do plano, que é a única pergunta que importa antes de gastar.
 */
export default function Market() {
  const { cashflow, overrides, addEntry, removeEntry } = usePlan();

  const [mes, setMes] = useState(() => {
    // O mês de hoje, que é onde um gasto de hoje cai. O primeiro mês ainda não
    // reconciliado parecia o certo e não era: o extrato só fixa Ago e Nov/2026,
    // por isso «o primeiro em aberto» é Jul/2026 — um mês que já passou.
    const agora = mesDoPlano(new Date());
    if (agora) return agora;
    const aberto = cashflow.months.find(m => !m.reconciled);
    return aberto?.month ?? 1;
  });
  const [rotulo, setRotulo] = useState("");
  const [valor, setValor] = useState("");

  const apertado = useMemo(() => {
    let pior = cashflow.months[0];
    for (const m of cashflow.months) {
      if (m.balance < pior.balance) pior = m;
    }
    return pior;
  }, [cashflow]);

  const escolhido = cashflow.months.find(m => m.month === mes);
  const lancados = overrides[mes]?.entries ?? [];

  const quantia = Number.parseFloat(valor.replace(",", "."));
  const valida = Number.isFinite(quantia) && quantia > 0 && rotulo.trim() !== "";

  function comprar(): void {
    if (!valida) return;
    // Negativo: no motor uma entrada é um lançamento com sinal, e uma compra é
    // dinheiro que sai. Guardar o valor positivo e negá-lo na leitura punha a
    // regra do sinal em dois sítios.
    addEntry(mes, rotulo.trim(), -Math.abs(quantia));
    setRotulo("");
    setValor("");
  }

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-[#bda985] px-4 py-3">
        <h2 className="font-[var(--pixel-font)] text-sm text-[#4a3012]">
          O mercado
        </h2>
        <p className="mt-1 text-xs text-[#6b5a40]">
          Lança um gasto num mês e vê o que faz ao plano inteiro.
        </p>
      </header>

      <dl className="grid grid-cols-2 gap-px border-b border-[#cdba96] bg-[#d6c49c]">
        <div className="bg-[#e4d6b7] px-3 py-2">
          <dt className="text-[10px] uppercase tracking-wide text-[#786849]">
            Mês mais apertado do plano
          </dt>
          <dd className="mt-0.5 text-sm tabular-nums text-[#3f3326]">
            {formatEur(apertado.balance)}
          </dd>
          <dd className="text-[10px] text-[#80704f]">{apertado.label}</dd>
        </div>
        <div className="bg-[#e4d6b7] px-3 py-2">
          <dt className="text-[10px] uppercase tracking-wide text-[#786849]">
            Saldo do mês escolhido
          </dt>
          <dd
            className={`mt-0.5 text-sm tabular-nums ${
              (escolhido?.balance ?? 0) < 0 ? "text-[#9d2f26]" : "text-[#3f3326]"
            }`}
          >
            {escolhido ? formatEur(escolhido.balance) : "—"}
          </dd>
          <dd className="text-[10px] text-[#80704f]">
            {escolhido?.label ?? ""}
          </dd>
        </div>
      </dl>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <label className="block text-[11px] text-[#5f4f36]">
          Em que mês
          <select
            value={mes}
            onChange={event => setMes(Number(event.target.value))}
            className="mt-1 w-full border border-[#bda985] bg-[#f2e8d2] px-2 py-1.5 text-xs text-[#3f3326]"
          >
            {cashflow.months.map(m => (
              <option key={m.month} value={m.month}>
                {m.label} · {formatEur(m.balance)}
              </option>
            ))}
          </select>
        </label>

        <div className="mt-3 flex gap-2">
          <label className="flex-1 text-[11px] text-[#5f4f36]">
            O que é
            <input
              value={rotulo}
              onChange={event => setRotulo(event.target.value)}
              placeholder="cama, bilhete, dentista"
              className="mt-1 w-full border border-[#bda985] bg-[#f2e8d2] px-2 py-1.5 text-xs text-[#3f3326] placeholder:text-[#9b8b6b]"
            />
          </label>
          <label className="w-28 text-[11px] text-[#5f4f36]">
            Quanto
            <input
              value={valor}
              onChange={event => setValor(event.target.value)}
              inputMode="decimal"
              placeholder="300"
              className="mt-1 w-full border border-[#bda985] bg-[#f2e8d2] px-2 py-1.5 text-right text-xs tabular-nums text-[#3f3326] placeholder:text-[#9b8b6b]"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={comprar}
          disabled={!valida}
          className="mt-3 w-full border border-[#9a855c] px-3 py-1.5 font-mono text-xs text-[#3f3326] enabled:hover:bg-[#d6c49c] disabled:border-[#d4c3a1] disabled:text-[#9b8b6b]"
        >
          Comprar
        </button>

        {lancados.length > 0 && (
          <>
            <h3 className="mt-5 text-[11px] uppercase tracking-wide text-[#786849]">
              Lançado em {escolhido?.label}
            </h3>
            <ul className="mt-1.5 space-y-1">
              {lancados.map(entrada => (
                <li
                  key={entrada.id}
                  className="flex items-baseline justify-between gap-3 border-l-2 border-[#a08b61] pl-2.5 text-xs"
                >
                  <span className="text-[#55462f]">{entrada.label}</span>
                  <span className="flex items-baseline gap-2">
                    <span className="tabular-nums text-[#9d2f26]">
                      {formatEur(entrada.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeEntry(mes, entrada.id)}
                      className="font-mono text-[10px] text-[#80704f] hover:text-[#9d2f26]"
                      aria-label={`Apagar ${entrada.label}`}
                    >
                      ✕
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}

        <p className="mt-5 border-t border-[#d4c3a1] pt-3 text-[10px] leading-relaxed text-[#80704f]">
          O que se lança aqui muda o plano inteiro: o livro-razão do banco, os
          caminhos e o mês mais apertado passam todos a contar com este gasto.
        </p>
      </div>
    </div>
  );
}
