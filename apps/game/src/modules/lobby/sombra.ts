import { DEFAULT_ASSUMPTIONS } from "@shared/finance/defaults";
import { correrPlano } from "@shared/finance/plan";
import { recadosDaSombra } from "@shared/finance/sombra";
import type { Assumptions, Overrides } from "@shared/finance/types";
import {
  porUrgencia,
  proximoRecado,
  type Recado,
} from "@shared/intelligence/recado";
import { vigiar, type Visto } from "@shared/intelligence/vigia";
import { loadBooks } from "@/modules/library/books";
import { recadosDosLivros } from "@/modules/library/recados";

/**
 * A ponte entre o plano e a criatura que anda atrás de ti.
 *
 * O mundo é imperativo e vive fora do React; o plano vive no `PlanContext`,
 * dentro dele. O que os dois partilham é o que está guardado — as três chaves
 * do `localStorage` — e o motor, que é função pura. Daí este módulo: lê o que
 * está guardado, corre o mesmo motor, e devolve frases.
 *
 * Não há aqui cópia do plano nem segunda projecção: o `correrPlano` é o mesmo
 * que o `PlanContext` chama. Se a sombra citasse um número que o livro-razão
 * não mostra, a regra dela — nunca dizer nada que não possa citar — deixava de
 * valer, porque a fonte que ela aponta não confirmaria a frase.
 */

const CHAVE_PRESSUPOSTOS = "atlas:finance:assumptions:v1";
const CHAVE_AJUSTES = "atlas:finance:overrides:v1";
const CHAVE_ALAVANCAS = "atlas:finance:strategies:v1";

function ler<T>(chave: string, omissao: T): T {
  try {
    const guardado = localStorage.getItem(chave);
    return guardado ? (JSON.parse(guardado) as T) : omissao;
  } catch {
    return omissao;
  }
}

/** Os recados de agora, do mais urgente para o menos. */
export function recados(): Recado[] {
  // Os dois domínios juntos e reordenados como um só. Um buraco no plano
  // continua a vir à frente de um livro atrasado, mas um livro atrasado vem à
  // frente do saldo final — e seria isso que se perdia se cada domínio falasse
  // na sua vez.
  return porUrgencia([...doPlano(), ...daTorre()]);
}

function doPlano(): Recado[] {
  try {
    return recadosDaSombra(
      correrPlano({
        // Fundido com os valores por omissão para que um campo novo do modelo
        // não fique `undefined` numa sessão antiga — o motor dividiria por ele
        // e a sombra citaria um NaN.
        assumptions: {
          ...DEFAULT_ASSUMPTIONS,
          ...ler<Partial<Assumptions>>(CHAVE_PRESSUPOSTOS, {}),
        },
        overrides: ler<Overrides>(CHAVE_AJUSTES, {}),
        strategies: ler<string[]>(CHAVE_ALAVANCAS, []).filter(
          id => typeof id === "string"
        ),
      })
    );
  } catch (erro) {
    // Uma sombra calada é um defeito; uma vila que rebenta porque o plano
    // guardado está estranho é pior. E é por domínio: a torre partida não
    // cala o que ela sabe do dinheiro.
    console.warn("[magrathea] a sombra não conseguiu ler o plano", erro);
    return [];
  }
}

function daTorre(): Recado[] {
  try {
    return recadosDosLivros(loadBooks());
  } catch (erro) {
    console.warn("[magrathea] a sombra não conseguiu ler a estante", erro);
    return [];
  }
}

/**
 * O que ela já disse nesta sessão.
 *
 * Em memória de propósito: a cada volta à vila ela recomeça pelo mais urgente,
 * e é isso que se quer — o buraco de Janeiro não deixa de ser notícia por já
 * ter sido dito ontem.
 */
const ditos: string[] = [];

/** O recado a dizer agora, ou `null` se não houver nada de novo. */
export function proximo(): Recado | null {
  const recado = proximoRecado(recados(), ditos);
  if (!recado) return null;
  if (ditos.includes(recado.id)) ditos.length = 0;
  ditos.push(recado.id);
  return recado;
}

const CHAVE_VIGIA = "atlas:sombra:visto:v1";

function lerVisto(): Visto {
  const guardado = ler<Record<string, unknown>>(CHAVE_VIGIA, {});
  const limpo: Visto = {};
  for (const [id, valores] of Object.entries(guardado)) {
    if (Array.isArray(valores) && valores.every(v => typeof v === "number")) {
      limpo[id] = valores as number[];
    }
  }
  return limpo;
}

/**
 * Há alguma coisa que valha interromper?
 *
 * Isto é a S5, e a diferença em relação a «diz uma vez por sessão» é tudo: o
 * registo do que já foi avisado vive no `localStorage` e não na memória da
 * página. Sem isso ela interrompia a cada recarga com a mesma notícia, que é
 * o caminho curto para ser ignorada — e no dia em que tivesse algo novo e
 * importante a dizer já ninguém lia os balões dela.
 *
 * Devolve `null` quando nada mudou de estado. **É o caso normal**, e é o
 * comportamento certo.
 */
export function urgente(): Recado | null {
  const { interromper, visto } = vigiar(recados(), lerVisto());
  try {
    localStorage.setItem(CHAVE_VIGIA, JSON.stringify(visto));
  } catch {
    /* sem sítio para guardar: ela volta a avisar, que é o lado seguro */
  }
  return interromper.find(r => !ditos.includes(r.id)) ?? null;
}

/** Esquece o que já avisou. Para o `window.__sombra` e para os testes à mão. */
export function esquecerAvisos(): void {
  try {
    localStorage.removeItem(CHAVE_VIGIA);
  } catch {
    /* nada a esquecer */
  }
}

/** Marca um recado como dito, para quem o mostrar por outra via. */
export function marcarDito(id: string): void {
  if (!ditos.includes(id)) ditos.push(id);
}
