/**
 * O metro.
 *
 * Isto existe porque a vila não tinha unidade nenhuma, e sem unidade não há
 * proporção — há só números que alguém afinou até parecer bem, cada um por sua
 * conta. O resultado via-se: as casas pareciam pequenas, a pessoa e os animais
 * pareciam enormes, e nenhuma das três coisas estava errada sozinha. Estavam
 * erradas **umas em relação às outras**, que é a única forma de uma proporção
 * estar errada.
 *
 * ## Como se sabe quanto vale uma unidade
 *
 * Não se escolheu: mediu-se. A vila é feita do kit CC0 do Kenney (`kit.ts`), e
 * o kit é internamente coerente — foi modelado por alguém com uma régua. As
 * peças, medidas no browser, em unidades do kit:
 *
 * | peça | mede | é, na vida |
 * | --- | --- | --- |
 * | `wall-doorway-round` | 1,00 de alto | uma porta: ~2 m |
 * | `wall` (um piso) | 1,00 | um pé-direito: ~2 m |
 * | `lantern` | 1,56 | um candeeiro de rua: ~3,1 m |
 * | `tree-high` | 3,74 | um pinheiro: ~7,5 m |
 * | `fountain-round` | 2,80 de largo | um chafariz: ~5,6 m |
 * | `windmill` | 4,98 | um moinho: ~10 m |
 *
 * Seis peças independentes, todas a dar o mesmo número: **uma unidade do kit
 * são dois metros**. Nenhuma delas foi escolhida para dar jeito — são as que
 * têm tamanho conhecido na vida real.
 *
 * ## E a vila dentro do mundo
 *
 * O `prepareTown` do cliente mede a vila e normaliza-a para 100 unidades de
 * largura, seja ela qual for. A nossa mede `MAP` (44) unidades do kit de lado.
 * Portanto:
 *
 *     1 unidade do kit  = 100/44 = 2,2727 unidades do mundo
 *     1 metro           = 2,2727 / 2 = 1,1364 unidades do mundo
 *
 * Nada disto move a vila. A vila fica onde está e do tamanho que está — é a
 * referência, porque é a única parte do mundo que foi medida. O que muda é o
 * tamanho de quem lá anda.
 *
 * ## Porque é uma constante e não uma medição
 *
 * Porque as personagens são criadas antes de a vila acabar de carregar: as
 * peças vêm de ficheiros e o `prepareTown` só sabe a escala quando chegarem.
 * Uma escala assíncrona obrigaria cada bicho a ficar à espera, ou a nascer do
 * tamanho errado e corrigir-se — e ver uma coisa a mudar de tamanho é pior do
 * que vê-la do tamanho errado desde o início.
 *
 * Os dois números de que depende (o `MAP` do `medidas.ts` e o 100) são nossos
 * e estão aqui ao lado. O `verificarEscala` é a rede: se a vila mudar de tamanho e alguém se
 * esquecer disto, o aviso diz exactamente o quê e quanto.
 */

import { MAP } from "../modules/lobby/medidas.js";

/**
 * Metros por unidade do kit.
 *
 * A tabela acima é a prova. Se um dia a vila deixar de ser feita deste kit,
 * este é o número a medir outra vez — e mede-se numa peça de tamanho conhecido
 * na vida real, não a olho.
 */
export const METROS_POR_UNIDADE_KIT = 2;

/**
 * A largura a que o `prepareTown` normaliza qualquer vila.
 *
 * Está escrito lá como um literal e aqui como uma constante com nome. Não é
 * duplicação a corrigir pela raiz: o `prepareTown` é código copiado da
 * referência e normaliza vilas que não são a nossa. O que isto diz é «quando a
 * vila for a nossa, é isto que sai».
 */
export const LARGURA_DO_MUNDO = 100;

/** Unidades do mundo por metro. */
export const METRO = LARGURA_DO_MUNDO / MAP / METROS_POR_UNIDADE_KIT;

/**
 * Metros, em unidades do mundo.
 *
 * Escreve-se `metros(1.75)` e lê-se uma pessoa. Escrever `1.99` e um
 * comentário a dizer «mais ou menos uma pessoa» é a mesma conta feita à mão e
 * esquecida na primeira vez que a vila mudar.
 */
export const metros = m => m * METRO;

/**
 * Confirma que a vila carregada é do tamanho que esta escala pressupõe.
 *
 * Chamada pelo `prepareTown` com a escala que ele próprio calculou. Não corrige
 * nada de propósito: corrigir em silêncio esconderia a causa, e a causa é
 * sempre a mesma — a vila mudou de tamanho e este ficheiro não soube.
 */
export function verificarEscala(escalaMedida) {
  const esperada = LARGURA_DO_MUNDO / MAP;
  if (Math.abs(escalaMedida - esperada) < 1e-3) return true;
  console.warn(
    `[magrathea] a vila carregou à escala ${escalaMedida.toFixed(4)} e a de ` +
      `client/src/lofi/escala.js pressupõe ${esperada.toFixed(4)}. ` +
      `Toda a gente lá dentro está ${(esperada / escalaMedida).toFixed(2)}x ` +
      `fora de proporção com as casas.`
  );
  return false;
}

/**
 * O tamanho de cada habitante, em metros.
 *
 * Numa tabela só, e não espalhado por sete ficheiros, porque uma proporção
 * entre dois números que estão em sítios diferentes não é uma proporção: é
 * duas decisões que ninguém comparou. Aqui lêem-se uns ao lado dos outros, que
 * é como o olho os vai ver.
 *
 * Estes são **quadros**, não figuras: o desenho tem margem à volta. A pessoa
 * ocupa 38 dos 40 píxeis do quadro, por isso 1,85 de quadro é 1,76 de pessoa.
 *
 * Os bichos são maiores do que na vida, de propósito e com medida. Um gato de
 * 50 cm a 30 metros da câmara é três píxeis e não se lê — e isto é um mundo
 * para se olhar, não uma maqueta. O que se corrigiu não foi o exagero; foi o
 * exagero **sem tecto**: o gato media três metros e a capivara quatro e meio,
 * e aí já não é estilo, é um erro que ninguém mediu.
 */
export const TAMANHO = {
  /** Uma pessoa: o jogador, a barista. 1,76 de figura. */
  pessoa: 1.85,
  /** A barista sem folha de treinador — o desenho antigo, mais baixo. */
  baristaAntiga: 1.59,
  /** Um gato grande. Na vida tem 50 cm do chão às orelhas. */
  gato: 0.8,
  /** O mesmo gato empoleirado: lê-se mais pequeno por estar mais longe. */
  gatoNoPoleiro: 0.64,
  /** Uma capivara, ao comprido. Na vida tem 1,2 m. */
  capivara: 1.5,
  /** Uma rã no nenúfar. Generosa: na vida cabia na palma da mão. */
  ra: 0.8,
};

/**
 * O que o mundo media antes de haver metro.
 *
 * Serve para converter o que foi afinado **contra** uma destas coisas sem ter
 * de reabrir cada decisão de arte. Um companheiro que chegava ao joelho
 * continua a chegar ao joelho; o que muda é o joelho. Um nenúfar que dava para
 * uma rã continua a dar para a rã.
 *
 * É uma tabela de conversão e não de verdade: cada linha é o tamanho **errado**
 * que uma coisa teve, guardado só para se poder desfazer o erro nas coisas que
 * foram medidas por ela. Uma linha daqui que já não tenha ninguém a convertê-la
 * deve ser apagada.
 */
export const ANTES = {
  /** A pessoa media cinco unidades. Daqui veio o companheiro, a sombra, o passo. */
  pessoa: 5,
  /** A rã media 2,2. Daqui vieram os nenúfares. */
  ra: 2.2,
};

/**
 * Converte um tamanho afinado contra o mundo antigo para o mundo novo.
 *
 * O segundo argumento diz **contra o quê** foi afinado, e tem de ser dito: um
 * nenúfar convertido pela pessoa dá um nenúfar errado, porque a pessoa e a rã
 * não encolheram na mesma proporção — cada uma passou a ter o seu tamanho e
 * não um múltiplo do da outra.
 */
export const comoDantes = (tamanhoAntigo, deQuem = "pessoa") =>
  (tamanhoAntigo * metros(TAMANHO[deQuem])) / ANTES[deQuem];

/**
 * A que velocidade cada um anda, em metros por segundo.
 *
 * Existe pela mesma razão que o `TAMANHO`, e a razão vê-se melhor aqui: o
 * ciclo de passos corre a **cadência fixa** e não por distância percorrida.
 * Portanto a velocidade decide o tamanho da passada — e uma pessoa que
 * encolheu para metade, à mesma velocidade, passa a dar passadas do dobro do
 * corpo. Os pés deslizam, e lê-se como patinagem.
 *
 * A pessoa anda mais depressa do que na vida, de propósito: 1,4 m/s é o passo
 * real e a vila tem 88 metros de lado. 3,3 é o compromisso que já lá estava —
 * o mesmo número de alturas por segundo de antes — e é o primeiro a mexer se a
 * vila passar a parecer grande de mais para se atravessar.
 */
export const VELOCIDADE = {
  /** A andar. A correr é isto vezes 1,5, como sempre foi. */
  pessoa: 3.3,
  /** Um passeio de capivara: elas não têm pressa. */
  capivara: 0.8,
  /** Um gato a aproximar-se: trote, não corrida. */
  gato: 3.5,
};
