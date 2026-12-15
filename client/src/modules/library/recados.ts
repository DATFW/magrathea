import { formatValue, verifyAnswer } from "@shared/intelligence/explain";
import { conta, porUrgencia, type Recado } from "@shared/intelligence/recado";
import { CALENDAR_2027, TOTAL_2027, YEAR_2027 } from "./calendar2027";
import type { Book } from "./books";

/**
 * O que a sombra tem para dizer sobre os livros — fase S3 de
 * `docs/atlas/sombra.md`.
 *
 * Mesma regra do dinheiro, e é por isso que o `Recado` vive na camada de
 * inteligência e não no motor financeiro: a sombra nunca diz nada que não
 * possa citar, e a fonte aqui é a torre de Alexandria.
 *
 * O calendário é de 2027 e hoje pode não ser 2027. Os três casos — antes,
 * durante e depois — dizem coisas diferentes, e o que ela **não** faz em
 * nenhum deles é dizer «estás a ir bem»: a diferença entre um companheiro e
 * uma mascote é esta.
 */

/** Um título do calendário conta como lido se está na estante como lido. */
function lidos(estante: Book[]): Set<string> {
  return new Set(
    estante
      .filter(livro => livro.state === "lido")
      .map(livro => livro.title.trim().toLowerCase())
  );
}

export function recadosDosLivros(
  estante: Book[],
  hoje: Date = new Date()
): Recado[] {
  const recados: Recado[] = [];
  const ano = hoje.getFullYear();
  const mes = hoje.getMonth() + 1;
  const jaLidos = lidos(estante);

  // — a estante —
  //
  // Vale sempre, seja que ano for: é a única coisa que ela sabe sobre o que
  // ele leu de facto, por oposição ao que o calendário manda ler.
  if (estante.length) {
    const total = conta("estante", "livros na estante", estante.length);
    const feitos = conta("estante-lidos", "livros lidos", jaLidos.size);
    recados.push({
      id: "estante",
      texto: `Tens ${formatValue(total)} livros na estante e ${formatValue(feitos)} lidos.`,
      fonte: "a torre de Alexandria",
      factos: [total, feitos],
      urgencia: 0,
    });
  }

  if (ano < YEAR_2027) {
    // — antes —
    //
    // Falta dizer quando começa e com quê. «34 livros» sozinho é a frase que
    // faz desistir em Março; o mês de Janeiro, com três títulos, não é.
    const janeiro = CALENDAR_2027[0];
    const total = conta("calendario-total", `títulos para ${YEAR_2027}`, TOTAL_2027);
    const primeiros = conta(
      "janeiro-titulos",
      `títulos de Janeiro de ${YEAR_2027}: ${janeiro.titles.join("; ")}`,
      janeiro.titles.length
    );
    recados.push({
      id: "calendario-por-comecar",
      texto: `O calendário de ${YEAR_2027} tem ${formatValue(total)} títulos e abre com ${formatValue(primeiros)} em Janeiro: ${janeiro.titles.join(", ")}.`,
      fonte: "a torre de Alexandria",
      factos: [total, primeiros],
      urgencia: 0,
    });
  } else if (ano === YEAR_2027) {
    const corrente = CALENDAR_2027[mes - 1];

    // — o atraso —
    //
    // Os meses que já passaram e deixaram títulos por ler. É o único recado
    // dos livros que interrompe, e interrompe por ser verificável: cada título
    // está escrito no calendário e a estante diz se foi lido.
    const atrasados = CALENDAR_2027.filter(m => m.month < mes)
      .flatMap(m => m.titles)
      .filter(t => !jaLidos.has(t.trim().toLowerCase()));

    if (atrasados.length) {
      const facto = conta(
        "atrasados",
        `títulos por ler de meses passados: ${atrasados.join("; ")}`,
        atrasados.length
      );
      recados.push({
        id: "livros-atrasados",
        texto:
          atrasados.length === 1
            ? `Ficou um título para trás: ${atrasados[0]}.`
            : `Ficaram ${formatValue(facto)} títulos para trás, a começar por ${atrasados[0]}.`,
        fonte: "a torre de Alexandria",
        factos: [facto],
        urgencia: 2,
      });
    }

    // — o mês —
    if (corrente) {
      const porLer = corrente.titles.filter(
        t => !jaLidos.has(t.trim().toLowerCase())
      );
      const facto = conta(
        "mes-titulos",
        `títulos de ${corrente.label}: ${corrente.titles.join("; ")}`,
        porLer.length
      );
      recados.push({
        id: "livros-do-mes",
        texto: porLer.length
          ? `${corrente.label} pede ${formatValue(facto)}: ${porLer.join(", ")}.`
          : `${corrente.label} está feito.`,
        fonte: "a torre de Alexandria",
        factos: [facto],
        urgencia: porLer.length ? 1 : 0,
      });
    }

    // — o que vem a seguir —
    const seguinte = CALENDAR_2027[mes];
    if (seguinte) {
      const facto = conta(
        "proximo-mes",
        `títulos de ${seguinte.label}: ${seguinte.titles.join("; ")}`,
        seguinte.titles.length
      );
      recados.push({
        id: "livros-a-seguir",
        texto: `${seguinte.label} traz ${formatValue(facto)}: ${seguinte.titles.join(", ")}.`,
        fonte: "a torre de Alexandria",
        factos: [facto],
        urgencia: 0,
      });
    }
  } else {
    // — depois —
    //
    // O calendário acabou. O que resta dizer é o que ele deixou feito, que é a
    // única conta que interessa a um ano que já passou.
    const feitos = CALENDAR_2027.flatMap(m => m.titles).filter(t =>
      jaLidos.has(t.trim().toLowerCase())
    );
    const facto = conta("calendario-feitos", `títulos de ${YEAR_2027} lidos`, feitos.length);
    const total = conta("calendario-total", `títulos de ${YEAR_2027}`, TOTAL_2027);
    recados.push({
      id: "calendario-fechado",
      texto: `De ${YEAR_2027} ficaram ${formatValue(facto)} títulos lidos, de ${formatValue(total)}.`,
      fonte: "a torre de Alexandria",
      factos: [facto, total],
      urgencia: 0,
    });
  }

  return porUrgencia(
    recados.filter(r => verifyAnswer(r.texto, r.factos, r.fonte).ok)
  );
}
