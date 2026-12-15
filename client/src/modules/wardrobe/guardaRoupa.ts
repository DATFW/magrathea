/**
 * O guarda-roupa, e a loja que o enche.
 *
 * A regra estrutural do `docs/atlas/sombra.md`, que vale para tudo o que
 * entra no mundo:
 *
 * > **Nada se veste, compra ou entra sem deixar rasto no plano. Se não custa
 * > nada, não vai para o mundo.**
 *
 * É ela que separa isto de um jogo de vestir com uma folha de cálculo
 * escondida atrás. Uma peça que não se comprou não se veste, e comprá-la é um
 * `addEntry` no mês — o mesmo mecanismo do mercado, que já existia e já estava
 * testado.
 *
 * O que este módulo **não** faz é lançar a despesa: isso é de quem tem o
 * plano à mão. Aqui só mora o catálogo e o que está pago.
 */

export type Tipo = "fato" | "chapeu" | "cabelo";

export interface Peca {
  /** O mesmo id da folha de sprites em `client/src/lofi/trainers.js`. */
  id: string;
  label: string;
  tipo: Tipo;
  /** Em euros. Zero é o que já é dele. */
  preco: number;
  /** O que a compra escreve no livro-razão. */
  rotulo: string;
}

export const TIPO_LABELS: Record<Tipo, string> = {
  fato: "Fato",
  chapeu: "Chapéu",
  cabelo: "Cabelo",
};

/**
 * O stock, com preços de rua.
 *
 * Não são números decorativos: entram no plano de 66 meses e mexem no mês
 * mais apertado, que é a única pergunta que importa antes de gastar.
 */
export const CATALOGO: Peca[] = [
  {
    id: "avatar",
    label: "Fato carvão",
    tipo: "fato",
    preco: 0,
    rotulo: "Roupa: fato carvão",
  },
  {
    id: "avatar-curto",
    label: "Cabelo curto",
    tipo: "cabelo",
    preco: 15,
    rotulo: "Cabeleireiro: corte curto",
  },
  {
    id: "avatar-boina",
    label: "Boina",
    tipo: "chapeu",
    preco: 35,
    rotulo: "Roupa: boina",
  },
  {
    id: "avatar-cartola",
    label: "Cartola",
    tipo: "chapeu",
    preco: 90,
    rotulo: "Roupa: cartola",
  },
  {
    id: "avatar-castanho",
    label: "Fato castanho",
    tipo: "fato",
    preco: 160,
    rotulo: "Roupa: fato castanho",
  },
  {
    id: "avatar-azul",
    label: "Fato azul",
    tipo: "fato",
    preco: 180,
    rotulo: "Roupa: fato azul",
  },
];

/** O que já é dele à partida: o que tem vestido no primeiro dia. */
export const DE_RAIZ = CATALOGO.filter(p => p.preco === 0).map(p => p.id);

export const CHAVE_GUARDA_ROUPA = "atlas:wardrobe:owned:v1";

export const pecaDe = (id: string): Peca | undefined =>
  CATALOGO.find(p => p.id === id);

/**
 * O que está pago.
 *
 * As peças de raiz entram sempre, mesmo que o que está guardado não as tenha:
 * ficar sem nada para vestir por causa de um `localStorage` estranho é um beco
 * sem saída, e não há aqui nada a defender — elas são grátis.
 */
export function pecasCompradas(): string[] {
  let guardadas: string[] = [];
  try {
    const bruto = localStorage.getItem(CHAVE_GUARDA_ROUPA);
    const lido: unknown = bruto ? JSON.parse(bruto) : [];
    if (Array.isArray(lido)) {
      guardadas = lido.filter(
        (id): id is string => typeof id === "string" && !!pecaDe(id)
      );
    }
  } catch {
    /* modo privado, ou lixo guardado: fica-se com o que é de raiz */
  }
  // Sem repetidos, e as de raiz primeiro. O que está guardado pode trazer o
  // mesmo id duas vezes — uma compra registada por duas vias — e uma montra
  // com a boina a dobrar seria um defeito visível.
  const todas = DE_RAIZ.slice();
  for (const id of guardadas) if (todas.indexOf(id) < 0) todas.push(id);
  return todas;
}

export const temPeca = (id: string): boolean => pecasCompradas().includes(id);

/**
 * Marca a peça como paga.
 *
 * Devolve `false` quando não havia nada a fazer — peça que não existe, ou já
 * comprada. Quem lança a despesa usa isto para não a lançar duas vezes.
 */
export function registarCompra(id: string): boolean {
  if (!pecaDe(id) || temPeca(id)) return false;
  try {
    localStorage.setItem(
      CHAVE_GUARDA_ROUPA,
      JSON.stringify(pecasCompradas().concat(id))
    );
  } catch {
    return false;
  }
  return true;
}
