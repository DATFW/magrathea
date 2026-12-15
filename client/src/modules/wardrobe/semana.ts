import { CATALOGO, pecaDe, type Peca } from "./guardaRoupa";

/**
 * O guarda-roupa da semana.
 *
 * É a única peça do pedido de Dezembro que precisou de motor novo, e o
 * `docs/atlas/sombra.md` diz porquê: o motor financeiro trabalha em meses, e
 * uma semana é outra granularidade.
 *
 * A pergunta que ele responde não é financeira — é *«o que visto esta semana
 * com o que tenho?»*. O que o liga ao dinheiro é o inverso, e é o que o
 * salva de ser um brinquedo: **vê-se depressa o que falta**, e o que falta
 * tem preço na loja.
 *
 * Nota sobre o modelo, que não é o óbvio. Cada peça do catálogo é um visual
 * **inteiro** — o fato, o cabelo e o chapéu vêm cozidos na mesma folha de
 * sprites, porque é assim que o Aseprite as exporta. Não há portanto
 * combinações a fazer: seis peças são seis fatos possíveis e não seis vezes
 * seis. Um motor que multiplicasse chapéus por fatos prometia um guarda-roupa
 * que o mundo não sabe desenhar.
 */

export const DIAS = [
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
  "Domingo",
] as const;

export interface Dia {
  /** 0 = Segunda. */
  indice: number;
  label: string;
  peca: Peca;
}

export interface Semana {
  dias: Dia[];
  /** Quantas peças diferentes a semana usa. */
  variedade: number;
  /** Dias em que se repete a peça do dia anterior. */
  repetidos: number;
}

/**
 * O número da semana ISO, para a semana ser sempre a mesma semana.
 *
 * Sem isto, cada abertura do painel sorteava uma semana nova e o guarda-roupa
 * deixava de ser um plano para ser um gerador de sugestões — que é a diferença
 * entre uma ferramenta e um brinquedo.
 */
export function semanaDe(data: Date): number {
  const d = new Date(
    Date.UTC(data.getFullYear(), data.getMonth(), data.getDate())
  );
  // Quinta-feira decide o ano da semana, que é a regra da ISO-8601.
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const janeiro = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - janeiro.getTime()) / 86400000 + 1) / 7);
}

/**
 * A semana vestida com o que ele tem.
 *
 * Reparte as peças por rotação, a começar num ponto que depende da semana: não
 * é sorteio, é a mesma volta começada noutro sítio, e assim duas semanas
 * seguidas não abrem com a mesma peça sem que nada mude de domingo para
 * segunda.
 */
export function vestirSemana(
  compradas: readonly string[],
  numeroDaSemana: number
): Semana {
  const pecas = compradas
    .map(id => pecaDe(id))
    .filter((p): p is Peca => !!p);

  if (!pecas.length) return { dias: [], variedade: 0, repetidos: 0 };

  const dias: Dia[] = DIAS.map((label, indice) => ({
    indice,
    label,
    peca: pecas[(indice + numeroDaSemana) % pecas.length],
  }));

  let repetidos = 0;
  for (let i = 1; i < dias.length; i++) {
    if (dias[i].peca.id === dias[i - 1].peca.id) repetidos++;
  }

  return {
    dias,
    variedade: Math.min(pecas.length, DIAS.length),
    repetidos,
  };
}

export interface Falta {
  peca: Peca;
  /** Peças diferentes que a semana passaria a ter. */
  variedadeGanha: number;
  /** Repetições seguidas que deixavam de existir. */
  repeticoesPoupadas: number;
}

/**
 * O que falta, por ordem de preço.
 *
 * É a ponte para o dinheiro, e é por isso que o número ao lado não é um
 * elogio à peça: é o que ela muda na semana, medido.
 *
 * São duas medidas porque uma não chega, e descobri-o a olhar para o painel:
 * com duas peças alternadas a semana já não tem repetições seguidas, por isso
 * «tira zero repetições» aparecia ao lado de todas as peças — verdade, e
 * inútil. Ele veste a mesma coisa quatro dias em sete, e o que a terceira
 * peça melhora é a **variedade**. Com sete peças nenhuma das duas medidas
 * sobe, e dizê-lo é mais honesto do que arranjar uma razão para vender a
 * oitava.
 */
export function oQueFalta(
  compradas: readonly string[],
  numeroDaSemana: number
): Falta[] {
  const agora = vestirSemana(compradas, numeroDaSemana);

  return CATALOGO.filter(p => compradas.indexOf(p.id) < 0)
    .map(peca => {
      const com = vestirSemana([...compradas, peca.id], numeroDaSemana);
      return {
        peca,
        variedadeGanha: Math.max(0, com.variedade - agora.variedade),
        repeticoesPoupadas: Math.max(0, agora.repetidos - com.repetidos),
      };
    })
    .sort((a, b) => a.peca.preco - b.peca.preco);
}
