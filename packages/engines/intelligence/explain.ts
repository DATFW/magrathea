/**
 * Explicar sem calcular — a invariante do ADR-006, verificada em vez de pedida.
 *
 * O ciclo do Magrathea é *interpretar → recuperar → calcular → explicar*, e até
 * aqui só o calcular estava ligado: o `complete` da interface `LanguageModel`
 * existe desde a fatia da memória e nunca teve um chamador.
 *
 * O que torna esta peça diferente de «mandar o plano ao modelo e mostrar o que
 * ele diz» é a regra:
 *
 * > Todo o número que aparece na resposta tem de ser um dos números dados.
 *
 * Isto costuma viver como uma frase no prompt, e uma frase no prompt não é uma
 * garantia. Um modelo que escreve «poupas cerca de 400 € por mês» num plano
 * onde esse número não existe produziu uma mentira com boa aparência — que é
 * exactamente o modo de falha que este projeto evita em todo o lado, e o mais
 * perigoso numa explicação sobre dinheiro.
 *
 * Por isso a regra é verificada depois, sobre o texto, e uma resposta que a
 * viole **não é entregue**.
 *
 * Aqui não há rede nem base de dados: é tudo função pura, e é por isso que a
 * parte onde um erro não dá erro — dá uma resposta errada com boa aparência —
 * está testada sem Docker.
 */

export type FactUnit = "EUR" | "count" | "months" | "percent";

export interface Fact {
  id: string;
  label: string;
  value: number;
  unit: FactUnit;
}

export interface ExplainPrompt {
  system: string;
  user: string;
}

export interface Verdict {
  ok: boolean;
  /** Os números da resposta que não foram dados, sem repetições. */
  invented: number[];
}

/**
 * Tecto de factos. Um prompt sem tecto é um custo sem tecto, e quarenta números
 * já é mais do que uma explicação consegue usar sem virar uma tabela.
 */
export const MAX_FACTS = 40;

/** Duas grandezas iguais a menos disto são a mesma. */
const EPSILON = 0.005;

/**
 * Um número, com separadores de milhar e parte decimal opcionais.
 *
 * O grupo de milhar exige **exactamente** três algarismos a seguir ao
 * separador. Sem isso, «até 2027 2028» juntava-se num só número de oito
 * algarismos, e a resposta passava a conter um número que ninguém escreveu.
 */
const NUMBER = /\d+(?:[.,\u00a0 ]\d{3})*(?:[.,]\d+)?/;

/**
 * Lê um número escrito à portuguesa.
 *
 * O último separador decide: se tiver exactamente três algarismos a seguir é
 * milhar, senão é a vírgula (ou o ponto) decimal. Assim `1.843` lê-se 1843 e
 * `1.843,50` lê-se 1843,5 — e `1,84` lê-se 1,84, que é o caso que uma regra
 * «ponto é milhar, vírgula é decimal» acertava por acaso e uma regra inglesa
 * errava sempre.
 */
export function parseNumber(token: string): number {
  const limpo = token.replace(/[\u00a0 ]/g, "");
  const ultimo = Math.max(limpo.lastIndexOf("."), limpo.lastIndexOf(","));

  if (ultimo === -1) return Number(limpo);

  const cauda = limpo.slice(ultimo + 1);
  if (cauda.length === 3) {
    // Milhar: fora com todos os separadores.
    return Number(limpo.replace(/[.,]/g, ""));
  }

  const inteiro = limpo.slice(0, ultimo).replace(/[.,]/g, "");
  return Number(`${inteiro}.${cauda}`);
}

/**
 * Os números que um texto contém, pela grandeza.
 *
 * Sem sinal de propósito: «−1.843 €» e «1.843 negativos» dizem o mesmo, e um
 * verificador que os tratasse como números diferentes rejeitava a segunda
 * forma — que é português corrente.
 */
export function extractNumbers(text: string): number[] {
  const encontrados: number[] = [];
  // Uma expressão nova por chamada: a global guarda o `lastIndex` entre usos, e
  // uma partilhada saltava metade do segundo texto sem dar erro.
  const padrao = new RegExp(NUMBER.source, "g");

  let match = padrao.exec(text);
  while (match !== null) {
    const valor = parseNumber(match[0]);
    if (Number.isFinite(valor)) encontrados.push(Math.abs(valor));
    match = padrao.exec(text);
  }

  return encontrados;
}

/**
 * Tudo o que foi dado ao modelo, e que portanto ele pode repetir.
 *
 * Não são só os valores dos factos. Os **rótulos** contam («saldo do pior mês,
 * Fev 2027» dá 2027), e a **pergunta** também. Sem isso, uma resposta que
 * nomeasse o mês era acusada de inventar o ano — e nomear o mês é exactamente
 * o que se quer que ela faça.
 */
export function knownNumbers(facts: Fact[], question: string): Set<number> {
  const conhecidos = new Set<number>();

  for (const facto of facts) {
    conhecidos.add(Math.abs(facto.value));
    for (const n of extractNumbers(facto.label)) conhecidos.add(n);
  }
  for (const n of extractNumbers(question)) conhecidos.add(n);

  return conhecidos;
}

function isKnown(valor: number, conhecidos: Set<number>): boolean {
  let encontrado = false;
  conhecidos.forEach(conhecido => {
    if (Math.abs(conhecido - valor) <= EPSILON) encontrado = true;
  });
  return encontrado;
}

/**
 * A resposta só usa números que lhe foram dados?
 *
 * Arredondar conta como inventar. «Cerca de 1.800 €» sobre um facto de 1.843 €
 * é um número novo, e é o caso que justifica tudo isto: soa inofensivo, soa
 * prestável, e é falso.
 */
export function verifyAnswer(
  answer: string,
  facts: Fact[],
  question: string
): Verdict {
  const conhecidos = knownNumbers(facts, question);
  const inventados: number[] = [];

  for (const valor of extractNumbers(answer)) {
    if (isKnown(valor, conhecidos)) continue;
    if (inventados.some(j => Math.abs(j - valor) <= EPSILON)) continue;
    inventados.push(valor);
  }

  return { ok: inventados.length === 0, invented: inventados };
}

/** À portuguesa, sem depender do ICU do Node estar completo. */
export function formatValue(fact: Fact): string {
  const negativo = fact.value < 0;
  const absoluto = Math.abs(fact.value);
  const casas = Number.isInteger(absoluto) ? 0 : 2;
  const [inteiro, decimal] = absoluto.toFixed(casas).split(".");
  const agrupado = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const numero = decimal ? `${agrupado},${decimal}` : agrupado;

  const corpo = negativo ? `-${numero}` : numero;
  if (fact.unit === "EUR") return `${corpo} €`;
  if (fact.unit === "percent") return `${corpo}%`;
  if (fact.unit === "months") return `${corpo} meses`;
  return corpo;
}

const SYSTEM = [
  "És o conselheiro de um simulador financeiro pessoal. Explicas em português de Portugal, em poucas frases, sem listas e sem preâmbulo.",
  "",
  "A regra que não podes quebrar: **todo o número que escreveres tem de ser um dos números que te forem dados**.",
  "",
  "- Nunca calcules. Nunca somes, subtraias, dividas nem tires percentagens.",
  "- Nunca arredondes. Escreve 1.843 e não «cerca de 1.800».",
  "- Escreve os ordinais por extenso: «o terceiro mês», nunca «o 3º mês».",
  "- Se a explicação precisar de um número que não tens, di-lo por palavras em vez de o inventares.",
  "",
  "Explicar o que os números querem dizer é o teu trabalho. Produzir números não é.",
].join("\n");

export function buildPrompt(question: string, facts: Fact[]): ExplainPrompt {
  if (facts.length === 0) {
    throw new Error("explain needs facts: explaining without them invites invention");
  }
  if (facts.length > MAX_FACTS) {
    throw new Error(`explain accepts at most ${MAX_FACTS} facts, received ${facts.length}`);
  }

  const lista = facts
    .map(facto => `- ${facto.label}: ${formatValue(facto)}`)
    .join("\n");

  return {
    system: SYSTEM,
    user: `Pergunta: ${question}\n\nOs números do plano:\n${lista}`,
  };
}
