import { useState } from "react";
import { usePlan } from "@/modules/finance/PlanContext";
import { analyzeBrLoan, brBreakEvenFx } from "@shared/finance/brLoan";
import {
  BR_LOAN_OFFER,
  LOAN_NOTES,
  MASTER_OPTIONS,
  MASTER_TRAPS,
  PURCHASE_RISKS,
  TUITION_LABELS,
} from "@shared/finance/defaults";
import { tuitionCost } from "@shared/finance/engine";
import { formatEur, formatPercent } from "@shared/finance/format";

/**
 * O cartório — as decisões de longo prazo.
 *
 * Quatro páginas antigas num lugar só: a compra, alugar contra comprar, o
 * empréstimo e os mestrados. Não cabiam no banco sem o transformar num menu de
 * oito abas, e um menu de oito abas é a aplicação financeira a voltar pela
 * porta das traseiras.
 *
 * O que as junta não é arrumação: é que **todas se decidem uma vez**, ao
 * contrário do plano mensal, que se olha sempre. Por isso são um sítio onde se
 * vai, e não uma aba do sítio onde se mora.
 *
 * Os números vêm todos do `PlanContext`, que já os calcula para as páginas
 * antigas. O que este painel acrescenta é pô-los ao lado dos **riscos** — a
 * folha dos riscos da compra, as armadilhas dos mestrados, as notas do
 * empréstimo. Numa decisão que se toma uma vez, o risco importa mais do que a
 * terceira casa decimal.
 */

type Secao = "compra" | "alugar" | "emprestimo" | "mestrados";

const SECOES: { id: Secao; label: string }[] = [
  { id: "compra", label: "A compra" },
  { id: "alugar", label: "Alugar vs comprar" },
  { id: "emprestimo", label: "O empréstimo" },
  { id: "mestrados", label: "Os mestrados" },
];

/**
 * Uma taxa com duas casas, e não com uma.
 *
 * O `formatPercent` arredonda a uma casa, e aqui isso destruía o assunto da
 * secção: a taxa anunciada é 7,45% ao mês e a que a parcela cobra é 7,81%, e a
 * uma casa as duas viram «7,5%» e «7,8%» — a diferença que o vendedor não
 * declarou encolhe para um detalhe de arredondamento.
 */
function taxaPrecisa(valor: number): string {
  return `${(valor * 100).toFixed(2).replace(".", ",")}%`;
}

/** Reais, inteiros. `toLocaleString` sobre um float dava «R$1819,931». */
function reais(valor: number): string {
  return `R$${Math.round(valor).toLocaleString("pt-PT")}`;
}

function Linha({ rotulo, valor, alerta }: { rotulo: string; valor: string; alerta?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[#d4c3a1] py-1">
      <span className="text-[11px] text-[#55462f]">{rotulo}</span>
      <span
        className={`shrink-0 text-xs tabular-nums ${
          alerta ? "text-[#9d2f26]" : "text-[#3f3326]"
        }`}
      >
        {valor}
      </span>
    </div>
  );
}

function Avisos({ titulo, itens }: { titulo: string; itens: string[] }) {
  return (
    <>
      <h3 className="mt-5 text-[11px] uppercase tracking-wide text-[#786849]">
        {titulo}
      </h3>
      <ul className="mt-1.5 space-y-1.5">
        {itens.map(item => (
          <li
            key={item}
            className="border-l-2 border-[#9d2f26]/50 pl-2.5 text-[11px] leading-relaxed text-[#55462f]"
          >
            {item}
          </li>
        ))}
      </ul>
    </>
  );
}

export default function Deeds() {
  const {
    assumptions,
    cashflow,
    houses,
    comparison,
    rentVsBuyA,
    rentVsBuyB,
    loans,
    referenceIncome,
  } = usePlan();
  const [secao, setSecao] = useState<Secao>("compra");
  const [casaB, setCasaB] = useState(false);

  const aluguer = casaB ? rentVsBuyB : rentVsBuyA;

  // A proposta real recebida no Brasil, não a aritmética de manual: a taxa
  // anunciada e a que a parcela de facto cobra são números diferentes, e a
  // diferença são encargos que ninguém declarou.
  const propostaBr = analyzeBrLoan(assumptions, assumptions.fxFuture);
  const cambioEquilibrio = brBreakEvenFx(assumptions);

  const propina = tuitionCost(assumptions);
  const propinaMensal =
    assumptions.masterYears > 0 ? propina / assumptions.masterYears / 12 : 0;
  const anosComMestrado = cashflow.years.filter(ano => ano.masters !== 0);

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-[#bda985] px-4 py-3">
        <h2 className="font-[var(--pixel-font)] text-sm text-[#4a3012]">
          O cartório
        </h2>
        <p className="mt-1 text-xs text-[#6b5a40]">
          As decisões que se tomam uma vez
        </p>
      </header>

      <nav className="flex flex-wrap gap-1 border-b border-[#cdba96] bg-[#ddcca6] px-2 py-1.5">
        {SECOES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSecao(id)}
            className={`border px-2.5 py-1 font-mono text-[10px] ${
              secao === id
                ? "border-[#8a6a2a] bg-[#cdb98f] text-[#3f3326]"
                : "border-transparent text-[#786849] hover:text-[#55462f]"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {secao === "compra" && (
          <>
            <p className="mb-2 text-[11px] leading-relaxed text-[#6b5a40]">
              Os dois candidatos reais, com a renda de referência de{" "}
              {formatEur(referenceIncome)}/mês.
            </p>
            {comparison.map(casa => (
              <section key={casa.price} className="mb-4">
                <h3 className="text-xs text-[#4a3012]">
                  {formatEur(casa.price)}
                  {!casa.affordable && (
                    <span className="ml-2 border border-[#9d2f26] px-1 text-[9px] text-[#9d2f26]">
                      prestação acima do tecto
                    </span>
                  )}
                </h3>
                <Linha rotulo="Entrada + impostos + gastos" valor={formatEur(casa.upfront)} />
                <Linha rotulo="Prestação mensal" valor={formatEur(casa.installment)} />
                <Linha
                  rotulo="Custo mensal total (com IBI, comunidade, seguro, manutenção)"
                  valor={formatEur(casa.monthlyCost)}
                />
                <Linha
                  rotulo="Poupança necessária, já com o colchão"
                  valor={formatEur(casa.savingsNeeded)}
                />
                <Linha
                  rotulo="Quando o saldo lá chega"
                  valor={casa.reachedMonth?.label ?? "depois de 2031"}
                  alerta={casa.reachedMonth === null}
                />
                <Linha
                  rotulo="Juros ao longo do prazo"
                  valor={formatEur(casa.totalInterest)}
                  alerta
                />
              </section>
            ))}
            <h3 className="mt-5 text-[11px] uppercase tracking-wide text-[#786849]">
              A faixa inteira
            </h3>
            <table className="mt-1.5 w-full text-[10px]">
              <thead className="text-[#786849]">
                <tr>
                  <th className="py-1 text-left font-normal">Preço</th>
                  <th className="py-1 text-right font-normal">Prestação</th>
                  <th className="py-1 text-right font-normal">Precisa poupar</th>
                  <th className="py-1 text-right font-normal">Lá chega em</th>
                </tr>
              </thead>
              <tbody>
                {houses.map(casa => (
                  <tr key={casa.price} className="odd:bg-[#00000006]">
                    <td className="py-0.5 text-[#55462f]">
                      {formatEur(casa.price)}
                      {!casa.affordable && (
                        <span className="ml-1.5 text-[#9d2f26]">
                          {" "}
                          acima do tecto
                        </span>
                      )}
                    </td>
                    <td className="py-0.5 text-right tabular-nums text-[#55462f]">
                      {formatEur(casa.installment)}
                    </td>
                    <td className="py-0.5 text-right tabular-nums text-[#55462f]">
                      {formatEur(casa.savingsNeeded)}
                    </td>
                    <td
                      className={`py-0.5 text-right tabular-nums ${
                        casa.reachedMonth ? "text-[#55462f]" : "text-[#9d2f26]"
                      }`}
                    >
                      {casa.reachedMonth?.label ?? "depois de 2031"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <Avisos titulo="O que corre mal" itens={PURCHASE_RISKS} />
          </>
        )}

        {secao === "alugar" && (
          <>
            <div className="mb-2 flex gap-1">
              {[rentVsBuyA, rentVsBuyB].map((caso, i) => (
                <button
                  key={caso.price}
                  type="button"
                  onClick={() => setCasaB(i === 1)}
                  className={`border px-2.5 py-1 font-mono text-[10px] ${
                    (i === 1) === casaB
                      ? "border-[#8a6a2a] bg-[#cdb98f] text-[#3f3326]"
                      : "border-[#c6b28d] text-[#786849] hover:text-[#55462f]"
                  }`}
                >
                  {formatEur(caso.price)}
                </button>
              ))}
            </div>
            <p className="mb-2 text-[11px] leading-relaxed text-[#6b5a40]">
              Casa de {formatEur(aluguer.price)}, contra continuar a alugar.
            </p>
            <Linha
              rotulo="Aluguel no ano da compra (também ele sobe)"
              valor={`${formatEur(aluguer.rentAtPurchase)}/mês`}
            />
            <Linha
              rotulo="Custo mensal de ser dono"
              valor={`${formatEur(aluguer.monthlyCost)}/mês`}
            />
            <Linha
              rotulo="Diferença por mês"
              valor={`${formatEur(aluguer.monthlyDifference)}/mês`}
              alerta={aluguer.monthlyDifference > 0}
            />
            <Linha rotulo="Entrada" valor={formatEur(aluguer.upfront)} />
            <Linha
              rotulo="Ano em que comprar passa a compensar"
              valor={
                aluguer.breakEvenYear === null
                  ? "nunca no horizonte"
                  : String(aluguer.breakEvenYear)
              }
              alerta={aluguer.breakEvenYear === null}
            />

            <h3 className="mt-5 text-[11px] uppercase tracking-wide text-[#786849]">
              Ano a ano
            </h3>
            <table className="mt-1.5 w-full text-[9px]">
              <thead className="text-[#786849]">
                <tr>
                  <th className="py-1 text-left font-normal">Ano</th>
                  <th className="py-1 text-right font-normal">Aluguel pago</th>
                  <th className="py-1 text-right font-normal">Custo de posse</th>
                  <th className="py-1 text-right font-normal">Valorização</th>
                  <th className="py-1 text-right font-normal">Transação</th>
                  <th className="py-1 text-right font-normal">Custo real</th>
                  <th className="py-1 text-right font-normal">Compensa?</th>
                </tr>
              </thead>
              <tbody>
                {aluguer.rows.map(linha => (
                  <tr key={linha.year} className="odd:bg-[#00000006]">
                    <td className="py-0.5 text-[#55462f]">{linha.year}</td>
                    <td className="py-0.5 text-right tabular-nums text-[#55462f]">
                      {formatEur(linha.rentPaid)}
                    </td>
                    <td className="py-0.5 text-right tabular-nums text-[#55462f]">
                      {formatEur(linha.ownershipCost)}
                    </td>
                    <td className="py-0.5 text-right tabular-nums text-[#2f6b45]">
                      {formatEur(linha.appreciation)}
                    </td>
                    <td className="py-0.5 text-right tabular-nums text-[#55462f]">
                      {formatEur(linha.transactionCosts)}
                    </td>
                    <td className="py-0.5 text-right tabular-nums text-[#3f3326]">
                      {formatEur(linha.realCostOfBuying)}
                    </td>
                    <td
                      className={`py-0.5 text-right ${
                        linha.buyingWins ? "text-[#2f6b45]" : "text-[#9d2f26]"
                      }`}
                    >
                      {linha.buyingWins ? "sim" : "não"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {secao === "emprestimo" && (
          <>
            <h3 className="text-xs text-[#4a3012]">Em Espanha</h3>
            <Linha rotulo="Capital" valor={formatEur(loans.es.principal)} />
            <Linha rotulo="Prestação" valor={`${formatEur(loans.es.installment)}/mês`} />
            <Linha rotulo="Juros no total" valor={formatEur(loans.es.interestEur)} />

            <h3 className="mt-4 text-xs text-[#4a3012]">No Brasil</h3>
            <Linha
              rotulo="Capital"
              valor={reais(loans.br.principalBrl)}
            />
            <Linha
              rotulo="Prestação"
              valor={`${reais(loans.br.installmentBrl)}/mês`}
            />
            <Linha
              rotulo="Juros no total"
              valor={formatEur(loans.br.interestEur)}
              alerta
            />
            <Linha
              rotulo="Quantas vezes mais caro em juros"
              valor={`${(loans.br.interestEur / Math.max(1, loans.es.interestEur)).toFixed(1)}×`}
              alerta
            />

            <h3 className="mt-4 text-xs text-[#4a3012]">{BR_LOAN_OFFER.label}</h3>
            <p className="mb-1 text-[11px] leading-relaxed text-[#6b5a40]">
              A proposta que chegou de facto, e não a aritmética de manual. A
              taxa anunciada e a que a parcela cobra são números diferentes, e a
              diferença são encargos que ninguém declarou.
            </p>
            <Linha
              rotulo="Taxa anunciada, ao mês"
              valor={taxaPrecisa(propostaBr.statedRate)}
            />
            <Linha
              rotulo="Taxa que a parcela cobra, ao mês"
              valor={taxaPrecisa(propostaBr.impliedRate)}
              alerta
            />
            <Linha
              rotulo="Encargo escondido, por mês"
              valor={reais(propostaBr.hiddenCostPerMonth)}
              alerta
            />
            <Linha
              rotulo="Encargo escondido, no total"
              valor={reais(propostaBr.hiddenCostTotal)}
              alerta
            />
            <Linha
              rotulo="Entra na conta hoje"
              valor={formatEur(propostaBr.receivedEur)}
            />
            <Linha
              rotulo="Juros, em euros"
              valor={formatEur(propostaBr.interestEur)}
              alerta
            />
            <Linha
              rotulo="Juros como fração do que recebeste"
              valor={formatPercent(propostaBr.interestRatio)}
              alerta
            />
            <Linha
              rotulo="Câmbio a que esta proposta empatava com a espanhola"
              valor={cambioEquilibrio.toFixed(2)}
            />

            <Avisos titulo="As respostas que se costumam dar" itens={LOAN_NOTES} />
          </>
        )}

        {secao === "mestrados" && (
          <>
            {MASTER_OPTIONS.map(opcao => (
              <section key={opcao.name} className="mb-4">
                <h3 className="text-xs text-[#4a3012]">
                  {opcao.name} · {opcao.program}
                </h3>
                <Linha rotulo="Duração" valor={opcao.duration} />
                <Linha rotulo="Língua" valor={opcao.language} />
                <Linha rotulo="Residente" valor={opcao.resident} />
                <Linha rotulo="Não-residente" valor={opcao.nonResident} />
                <Linha rotulo="Dá acesso a doutoramento" valor={opcao.phd} />
                <Linha rotulo="Compatível com trabalhar" valor={opcao.workCompatibility} />
                <Linha rotulo="Alinhamento" valor={opcao.alignment} />
              </section>
            ))}
            <h3 className="mt-5 text-[11px] uppercase tracking-wide text-[#786849]">
              O que isto faz ao plano
            </h3>
            <Linha
              rotulo="Cenário"
              valor={TUITION_LABELS[assumptions.tuitionScenario]}
            />
            <Linha rotulo="Propina total" valor={formatEur(propina)} />
            <Linha
              rotulo="Mensalizada, durante o curso"
              valor={`${formatEur(propinaMensal)}/mês`}
            />
            <Linha
              rotulo="Anos do plano que ela toca"
              valor={
                anosComMestrado.length === 0
                  ? "nenhum"
                  : anosComMestrado.map(ano => ano.year).join(", ")
              }
            />

            <Avisos titulo="As armadilhas" itens={MASTER_TRAPS} />
          </>
        )}
      </div>
    </div>
  );
}
