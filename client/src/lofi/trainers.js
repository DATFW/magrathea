// As personagens jogáveis, partilhadas entre o cliente 3D, o mural e o Worker.
//
// Isto era a lista de treinadores da referência, e apontava para
// `/assets/personagens/*.png` — arte da Nintendo que não está nem pode estar
// neste repositório. Eram sete imagens partidas, e é daí que vinham os
// bonecos quadrados do ecrã de entrada: o motor não encontrava folha nenhuma
// e caía no gerador de recurso dele, de 16 píxeis.
//
// Agora é a nossa, desenhada no Aseprite a partir de `art/personagem/`. A
// folha vem do `export-character.lua` e tem a grelha 4×4 que o motor sabe
// ler — quatro direcções em linhas, quatro passos em colunas, 32 píxeis,
// sem vão, a começar no canto.
//
// Com uma excepção, e são os três fatos: vêm de uma folha gerada fora,
// trazida pelo `scripts/folha_gerada.py` e tingida pelo
// `scripts/recolorir_fato.py`, de 40 píxeis. Uma cor de fato não se desenha
// outra vez — tinge-se.
//
// As outras três — boina, cartola, cabelo curto — mudam a forma e não a cor,
// e por isso continuam do Aseprite. Vê-se que são outra mão, e fica por
// resolver.

/** O recorte da folha que o `export-character.lua` escreve. */
import { pecasCompradas } from "../modules/wardrobe/guardaRoupa.js";

const grelha = (lado) => ({
  layout: "grid",
  frame: lado,
  gap: 0,
  origin: [0, 0],
  // A ordem das etiquetas do Aseprite: sul, oeste, este, norte.
  rows: { down: 0, left: 1, right: 2, up: 3 },
  steps: 4,
});

const GRELHA_ATLAS = grelha(32);

/**
 * A grelha da folha que veio de fora, pelo `scripts/folha_gerada.py`.
 *
 * Quarenta e não trinta e dois, e isso **não** faz a pessoa maior: o boneco é
 * um plano de 1×1 com `scale.set(5, 5, 1)`, portanto um quadro ocupa sempre
 * cinco unidades do mundo, tenha os píxeis que tiver. O que muda é a
 * resolução — a figura mede 38 dos 40, a mesma proporção que 30 em 32 — e
 * para esta arte é precisa: a 32 os olhos morrem.
 *
 * O quadro tem de ser quadrado. Um quadro mais alto que largo mapeia-se ao
 * mesmo quadrado de cinco por cinco e a pessoa sai esticada.
 */
const GRELHA_GERADA = grelha(40);

/**
 * O guarda-roupa.
 *
 * Cada entrada é uma combinação de cabelo, chapéu e fato, gerada pelo
 * `scripts/aseprite/guarda-roupa.sh`. Mudar de roupa é escolher outra folha.
 *
 * Porque é que são folhas inteiras e não três camadas compostas no browser:
 * o contorno escuro da figura é **derivado da união das camadas**. Compor
 * cabelo, chapéu e corpo em tempo de execução daria contorno à volta do
 * cabelo por baixo do chapéu — e refazer o contorno a cada troca, no cliente,
 * é muito trabalho para poupar seis PNG de dois kilobytes.
 *
 * O `label` é o que aparece ao passar o rato, e descreve a roupa e não a
 * pessoa: é tudo a mesma pessoa.
 */
export const TRAINERS = [
  { id: "avatar", label: "Fato carvão", folha: "avatar-gerado", crop: GRELHA_GERADA },
  { id: "avatar-azul", label: "Fato azul", folha: "avatar-azul-gerado", crop: GRELHA_GERADA },
  { id: "avatar-castanho", label: "Fato castanho", folha: "avatar-castanho-gerado", crop: GRELHA_GERADA },
  { id: "avatar-boina", label: "Boina" },
  { id: "avatar-cartola", label: "Cartola" },
  { id: "avatar-curto", label: "Cabelo curto" },
].map((v) => ({
  crop: GRELHA_ATLAS,
  ...v,
  // O `folha` separa **quem é a peça** de **que ficheiro a desenha**. O fato
  // carvão é o que ele veste de origem e o id está guardado no `localStorage`
  // de quem já cá entrou; trocar-lhe o desenho não pode querer dizer trocar-
  // -lhe o nome, senão quem o tinha vestido acorda sem ele.
  sheet: `/assets/personagem/${v.folha || v.id}.png`,
  // -1: a folha tem paleta própria e não se recolore nada por cima dela.
  defaultCap: -1,
  female: false,
}));

export const TRAINER_IDS = TRAINERS.map((t) => t.id);

const BY_ID = new Map(TRAINERS.map((t) => [t.id, t]));

/** O id por omissão: o primeiro da lista, não um nome escrito à mão. */
export const DEFAULT_TRAINER = TRAINERS[0].id;

/** Reduz qualquer valor vindo de fora a um id conhecido. */
export const normalizeTrainer = (g) => (BY_ID.has(g) ? g : DEFAULT_TRAINER);

/**
 * Reduz a um id conhecido **e pago**.
 *
 * O `normalizeTrainer` nao chega e nao e para chegar: a montra precisa de
 * desenhar as pecas que ainda nao sao dele, e se ele as colapsasse na peca por
 * omissao a loja mostrava o mesmo fato seis vezes. Quem **veste** usa isto;
 * quem **mostra** usa o outro.
 *
 * E a ultima fechadura da regra «uma peca que nao se compra nao se veste»: o
 * selector ja tranca o que nao esta pago, mas um `localStorage` antigo com uma
 * cartola la dentro vestia-a sem passar pela caixa.
 */
export const vestivel = (g) => {
  const id = normalizeTrainer(g);
  return pecasCompradas().indexOf(id) >= 0 ? id : DEFAULT_TRAINER;
};

/** Os ids que ele pode vestir hoje, pela ordem do catalogo. */
export const idsVestiveis = () => {
  const compradas = pecasCompradas();
  return TRAINER_IDS.filter((id) => compradas.indexOf(id) >= 0);
};

/** Os dados de uma personagem por id. */
export const trainerMeta = (g) => BY_ID.get(normalizeTrainer(g));

/** Se usa estilo feminino (o símbolo do crachá no mural). */
export const isFemaleTrainer = (g) => !!trainerMeta(g).female;
