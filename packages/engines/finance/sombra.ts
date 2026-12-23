import { formatValue, verifyAnswer } from "../intelligence/explain.js";
import {
  conta,
  euros,
  porUrgencia,
  type Recado,
} from "../intelligence/recado.js";
import { STRATEGIES } from "./strategies.js";
import { PLAN_START_MONTH, PLAN_START_YEAR, PLAN_HORIZON_MONTHS } from "./types.js";
import type { MonthRow } from "./types.js";
import type { PlanoCorrido } from "./plan.js";

/**
 * O que a sombra tem para dizer sobre o plano — fase S2 de `docs/atlas/sombra.md`.
 *
 * A regra que a salva de virar mascote está escrita lá e é esta:
 *
 * > **A sombra nunca diz nada que não possa citar.**
 *
 * Aqui ela cumpre-se de duas maneiras, e a segunda é a que importa. A primeira
 * é que cada recado carrega a sua `fonte` — o sítio da vila onde a pessoa
 * confirma o que ela disse. A segunda é que **cada frase passa pelo
 * verificador do `explain`** antes de sair: se contiver um número que não lhe
 * foi dado, não é entregue.
 *
 * Verificar frases de molde parece redundante — fui eu que as escrevi, os
 * números vêm das variáveis. Não é: é o que impede que a S4, quando um modelo
 * começar a escrever estas frases, entre por uma porta sem fechadura. A porta
 * fica fechada desde já, e com a chave testada.
 *
 * Nada aqui usa modelo nenhum, nem rede. É aritmética do motor e texto fixo.
 */

/**
 * O mês do plano em que uma data cai, ou `null` se cair fora.
 *
 * O plano é Jul/2026 → Dez/2031 e o mês 1 é Julho de 2026. Uma sombra que
 * falasse do «mês corrente» sem isto falaria sempre do primeiro.
 */
export function mesDoPlano(data: Date): number | null {
  const mes =
    (data.getFullYear() - PLAN_START_YEAR) * 12 +
    (data.getMonth() + 1 - PLAN_START_MONTH) +
    1;
  return mes >= 1 && mes <= PLAN_HORIZON_MONTHS ? mes : null;
}

/**
 * Os recados possíveis, por ordem de urgência.
 *
 * Devolve **todos** os que são verdade neste momento; escolher qual se diz é
 * outra decisão, e é de quem a está a mostrar.
 */
export function recadosDaSombra(
  plano: PlanoCorrido,
  hoje: Date = new Date()
): Recado[] {
  const { cashflow } = plano;
  const recados: Recado[] = [];

  // — o buraco —
  //
  // Primeiro de tudo, porque é a única coisa que o plano diz que não se pode
  // adiar: um saldo negativo não é um mês mau, é um mês impossível.
  const negativo = cashflow.firstNegativeMonth;
  if (negativo) {
    const facto = euros(
      "primeiro-negativo",
      `saldo em ${negativo.label}`,
      negativo.balance
    );
    recados.push({
      id: "primeiro-negativo",
      texto: `O saldo fica negativo em ${negativo.label}: ${formatValue(facto)}.`,
      fonte: "o livro-razão, no banco",
      factos: [facto],
      urgencia: 3,
    });
  } else {
    // — o aperto —
    //
    // Só quando não há buraco. Dizer «o mês mais apertado é X» a seguir a
    // «ficas a zero em Y» era empurrar a notícia importante para segundo plano.
    const apertado = cashflow.lowestBalance;
    const mensal =
      plano.effectiveAssumptions.rent2026 +
      plano.effectiveAssumptions.variableCosts;
    const facto = euros(
      "mes-apertado",
      `saldo em ${apertado.label}`,
      apertado.balance
    );
    recados.push({
      id: "mes-apertado",
      texto: `O mês mais apertado é ${apertado.label}: ${formatValue(facto)} em conta.`,
      fonte: "o livro-razão, no banco",
      factos: [facto],
      urgencia: apertado.balance < mensal * 2 ? 2 : 1,
    });
  }

  // — o mês em que estamos —
  const indice = mesDoPlano(hoje);
  const corrente: MonthRow | undefined = indice
    ? cashflow.months[indice - 1]
    : undefined;

  if (corrente) {
    const facto = euros(
      "poupanca-do-mes",
      `poupança de ${corrente.label}`,
      corrente.savings
    );
    recados.push({
      id: "poupanca-do-mes",
      texto:
        corrente.savings >= 0
          ? `Em ${corrente.label} o plano poupa ${formatValue(facto)}.`
          : `Em ${corrente.label} sai mais do que entra: ${formatValue(facto)}.`,
      fonte: "o livro-razão, no banco",
      factos: [facto],
      urgencia: corrente.savings < 0 ? 1 : 0,
    });

    // — o que foi lançado à mão —
    //
    // O mais pesado, não o mais recente: um café lançado ontem não interessa a
    // ninguém, e a renda lançada no mês passado interessa sempre.
    const pesado = [...corrente.entries].sort(
      (a, b) => Math.abs(b.amount) - Math.abs(a.amount)
    )[0];
    if (pesado) {
      const facto = euros(
        "lancamento",
        `«${pesado.label}» em ${corrente.label}`,
        pesado.amount
      );
      recados.push({
        id: "lancamento",
        texto: `Lançaste «${pesado.label}» em ${corrente.label}: ${formatValue(facto)}.`,
        fonte: "o livro-razão, no banco",
        factos: [facto],
        urgencia: 0,
      });
    }
  }

  // — as alavancas —
  const ligadas = STRATEGIES.filter(s => plano.strategies.includes(s.id));
  if (ligadas.length) {
    const nomes = ligadas.map(s => `«${s.label}»`).join(", ");
    // O nome da alavanca entra no rótulo do facto, e não é enfeite: metade
    // deles traz números — «Gastar o mínimo (€800/mês)», «Aluguel de €450». Sem
    // isto, nomear a alavanca ligada era inventar o 800, e o verificador —
    // correctamente — deitava a frase fora.
    const facto = conta(
      "alavancas-ligadas",
      `alavancas ligadas: ${nomes}`,
      ligadas.length
    );
    recados.push({
      id: "alavancas-ligadas",
      texto:
        ligadas.length === 1
          ? `Tens uma alavanca ligada: ${nomes}.`
          : `Tens ${formatValue(facto)} alavancas ligadas: ${nomes}.`,
      fonte: "os caminhos, no cartório",
      factos: [facto, conta("alavancas-total", "alavancas no total", STRATEGIES.length)],
      urgencia: 0,
    });
  } else {
    const facto = conta("alavancas-total", "alavancas no total", STRATEGIES.length);
    recados.push({
      id: "alavancas-nenhuma",
      texto: `Não tens nenhuma alavanca ligada. Há ${formatValue(facto)} à espera no cartório.`,
      fonte: "os caminhos, no cartório",
      factos: [facto],
      urgencia: 1,
    });
  }

  // — o fim —
  const ultimo = cashflow.months[cashflow.months.length - 1];
  const saldo = euros("saldo-final", `saldo em ${ultimo.label}`, cashflow.finalBalance);
  const patrimonio = euros(
    "patrimonio-final",
    `património em ${ultimo.label}`,
    cashflow.finalNetWorth
  );
  recados.push({
    id: "saldo-final",
    texto: `No fim do plano, ${ultimo.label}, ficam ${formatValue(saldo)} em conta — ${formatValue(patrimonio)} com o bitcoin contado.`,
    fonte: "o livro-razão, no banco",
    factos: [saldo, patrimonio],
    urgencia: 0,
  });

  return porUrgencia(
    recados.filter(r => verifyAnswer(r.texto, r.factos, r.fonte).ok)
  );
}

export { proximoRecado, type Recado, type Urgencia } from "../intelligence/recado.js";
