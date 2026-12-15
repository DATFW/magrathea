/**
 * As medidas da vila, sozinhas num ficheiro.
 *
 * Um ficheiro para uma constante parece exagero e não é. O `escala.js` do
 * cliente precisa de saber quanto mede a vila para saber quanto vale um metro,
 * e precisa de o saber **cedo** — as personagens nascem antes de a vila
 * carregar. Importá-lo do `village.ts` puxava, por causa de um número, o
 * módulo inteiro: o kit, os modelos, o `BufferGeometryUtils`, setecentos
 * kilobytes que só fazem falta quando se entra.
 *
 * Uma medida é das coisas mais baratas de ler e das mais caras de duplicar.
 * Fica aqui, onde quem a quer a leva sem levar mais nada.
 */

/**
 * O lado da vila, em unidades do kit (uma unidade são dois metros).
 *
 * Quarenta e quatro: oitenta e oito metros de lado. Mudar isto muda a escala
 * de toda a gente que lá anda — o `verificarEscala` do `escala.js` avisa se
 * alguém mudar um e esquecer o outro.
 */
export const MAP = 44;
