import { describe, expect, it } from "vitest";
// @ts-expect-error — a vila é JavaScript da cópia, sem tipos
import { pickPlace, placeAt, PLACES } from "./places.js";
// @ts-expect-error — idem
import { HOME, SCENES } from "./scenes.js";

/**
 * Os nomes dos lugares da vila.
 *
 * Este teste existe por uma coisa que se viu no ecrã: andei pela vila e li
 * **«MAIN STREET / LOFI LOBBY»** por cima dela. O resto da interface já estava
 * em português há muito, mas o letreiro dos lugares vinha de um ficheiro da
 * referência que ninguém tinha aberto, e um nome não traduzido não dá erro
 * nenhum — só aparece, em inglês, no meio de uma coisa que é nossa.
 *
 * E ao traduzi-lo percebi o resto: aquelas partes eram da cidade dela. A nossa
 * vila é um lugar só, e o `places.js` explica porquê.
 */

const DA_REFERENCIA = ["lofi", "lobby", "street", "pond", "park", "the "];

const nomes = (): string[] => [
  ...Object.values(SCENES).map((s: any) => s.name as string),
  ...Object.values(PLACES).flatMap((lista: any) => lista.map((p: any) => p.name as string)),
];

describe("os nomes dos lugares", () => {
  it("nenhum lugar fala a língua da referência", () => {
    for (const nome of nomes()) {
      for (const palavra of DA_REFERENCIA) {
        expect(nome.toLowerCase(), nome).not.toContain(palavra);
      }
    }
  });

  it("a vila é um lugar só, e tem o nosso nome", () => {
    expect(SCENES[HOME].name).toBe("A Vila");
    expect(PLACES[HOME]).toBeUndefined();
    for (const [x, z] of [
      [0, 0],
      [22, 23], // onde a lagoa da referência me dizia que eu estava
      [0, 76], // e onde ficava a feira dela, a sul do fim da nossa vila
    ]) {
      expect(placeAt(HOME, x, z), `(${x}, ${z})`).toEqual({
        id: HOME,
        name: "A Vila",
        scene: "",
      });
    }
  });

  it("cada cena é um lugar com o seu nome", () => {
    for (const [id, cena] of Object.entries(SCENES) as [string, any][]) {
      expect(placeAt(id, cena.spawn.x, cena.spawn.z)).toEqual({
        id,
        name: cena.name,
        scene: "",
      });
    }
  });

  it("o mecanismo das partes continua de pé, para quem venha a precisar dele", () => {
    // Nenhuma cena nossa tem partes hoje. O dia em que a torre tiver andares,
    // ou o lago uma margem com nome, isto é o que vai medir onde se está.
    const lista = [
      { id: "cave", name: "A gruta", box: { z0: 10 } },
      { id: "margem", name: "A margem" },
    ];
    expect(pickPlace(lista, 0, 20)?.id).toBe("cave");
    expect(pickPlace(lista, 0, 0)?.id).toBe("margem");
  });

  it("não responde a coordenadas que não são coordenadas", () => {
    for (const cena of ["", "nope", "__proto__"]) expect(placeAt(cena, 0, 0)).toBeNull();
    expect(placeAt(HOME, NaN, 0)).toBeNull();
    expect(placeAt(HOME, 0, Infinity)).toBeNull();
  });
});
