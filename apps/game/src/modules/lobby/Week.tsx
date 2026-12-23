import { useMemo } from "react";
import { formatEur } from "@shared/finance/format";
import { pecasCompradas } from "@/modules/wardrobe/guardaRoupa";
import { oQueFalta, semanaDe, vestirSemana } from "@/modules/wardrobe/semana";

/**
 * O guarda-roupa da semana, dentro de casa.
 *
 * É aqui e não na loja de propósito: a loja é onde se gasta, isto é onde se
 * vê o que já se tem. Pô-los no mesmo sítio transformava o planeamento numa
 * montra, e a pergunta que isto responde — *«o que visto esta semana com o
 * que tenho?»* — deixava de se poder fazer sem passar pelos preços.
 *
 * Os preços aparecem na mesma, em baixo, mas depois da resposta e só para o
 * que falta.
 */
export default function Week() {
  const compradas = useMemo(() => pecasCompradas(), []);
  const semana = useMemo(() => semanaDe(new Date()), []);
  const plano = useMemo(
    () => vestirSemana(compradas, semana),
    [compradas, semana]
  );
  const falta = useMemo(
    () => oQueFalta(compradas, semana),
    [compradas, semana]
  );

  const hoje = (new Date().getDay() + 6) % 7; // 0 = Segunda

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-[#bda985] px-4 py-3">
        <h2 className="font-[var(--pixel-font)] text-sm text-[#4a3012]">
          A semana
        </h2>
        <p className="mt-1 text-xs text-[#6b5a40]">
          {plano.dias.length
            ? `${plano.variedade} peças para sete dias · ${plano.repetidos} repetições`
            : "Não tens nada para vestir."}
        </p>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {/* Linhas apertadas: sete dias e o que falta têm de caber juntos, ou a
            ponte para o dinheiro fica abaixo da dobra e ninguém a vê. */}
        <ul className="space-y-px">
          {plano.dias.map(dia => (
            <li
              key={dia.indice}
              className={`flex items-center justify-between gap-3 border px-3 py-1 ${
                dia.indice === hoje
                  ? "border-[#8a6a2a] bg-[#efe2c4]"
                  : "border-[#cdba96] bg-[#e4d6b7]"
              }`}
            >
              <span className="font-mono text-xs text-[#786849]">
                {dia.label}
                {dia.indice === hoje ? " · hoje" : ""}
              </span>
              <span className="text-sm text-[#4a3012]">{dia.peca.label}</span>
            </li>
          ))}
        </ul>

        {falta.length > 0 && (
          <section className="mt-3">
            <h3 className="mb-1.5 text-[10px] uppercase tracking-wide text-[#786849]">
              O que falta, e quanto custa
            </h3>
            <ul className="space-y-px">
              {falta.map(({ peca, variedadeGanha, repeticoesPoupadas }) => (
                <li
                  key={peca.id}
                  className="flex items-center justify-between gap-3 border border-[#cdba96] bg-[#e4d6b7] px-3 py-1"
                >
                  <span className="text-xs text-[#4a3012]">{peca.label}</span>
                  <span className="font-mono text-[11px] text-[#6b5a40]">
                    {formatEur(peca.preco)}
                    {variedadeGanha > 0
                      ? " · mais uma peça na semana"
                      : repeticoesPoupadas > 0
                        ? ` · tira ${repeticoesPoupadas} repetições`
                        : " · já não muda a semana"}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <footer className="border-t border-[#cdba96] bg-[#ddcca6] px-4 py-2">
        <p className="font-mono text-[10px] text-[#6b5a40]">
          Semana {semana}. Compra-se no mercado, na loja de roupa.
        </p>
      </footer>
    </div>
  );
}
