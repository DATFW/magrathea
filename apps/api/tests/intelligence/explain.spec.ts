import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { AppError } from "../../src/errors/app-error.js";
import { explain } from "../../src/modules/intelligence/intelligence.service.js";
import type {
  Embedding,
  LanguageModel,
  Prompt,
} from "../../src/intelligence/language-model.js";
import type { Fact } from "../../../../packages/engines/intelligence/explain.js";

/**
 * O serviço de explicação, sem rede e sem base de dados.
 *
 * O modelo é injectado, por isso a parte que importa — a resposta ser
 * verificada antes de sair — prova-se sem Ollama a correr e sem Docker. É a
 * mesma razão que pôs a composição de caminhos e a recuperação em motores
 * puros: a parte onde um erro não dá erro tem de ser a parte mais testada.
 */
const FACTOS: Fact[] = [
  { id: "pior", label: "pior mês, Fev 2027", value: -1843, unit: "EUR" },
  { id: "neg", label: "meses negativos", value: 2, unit: "count" },
];

function modeloQueResponde(answer: string): LanguageModel {
  return {
    async complete(_prompt: Prompt): Promise<string> {
      return answer;
    },
    async embed(): Promise<Embedding> {
      throw new Error("não devia ser chamado");
    },
  };
}

describe("explicar sem inventar", () => {
  it("IN-01 uma resposta que só usa os números dados é entregue", async () => {
    const resultado = await explain(
      modeloQueResponde(
        "O plano não fecha: dois meses ficam abaixo de zero, e o pior é Fev 2027 com -1.843 €."
      ),
      "porque é que não fecha?",
      FACTOS
    );

    expect(resultado.answer).toContain("1.843");
  });

  it("IN-02 uma resposta com um número inventado **não** é entregue", async () => {
    // Não é entregue com um aviso ao lado: não é entregue. Um aviso ao lado de
    // um número errado continua a pôr o número errado no ecrã de quem decide
    // com ele.
    const erro = await explain(
      modeloQueResponde("Com mais 400 € por mês o plano fechava."),
      "porque é que não fecha?",
      FACTOS
    ).catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(AppError);
    expect((erro as AppError).status).toBe(502);
    expect(JSON.stringify((erro as AppError).details)).toContain("400");
  });

  it("IN-03 arredondar conta como inventar", async () => {
    const erro = await explain(
      modeloQueResponde("O pior mês fica em cerca de 1.800 €."),
      "quanto?",
      FACTOS
    ).catch((e: unknown) => e);

    expect((erro as AppError).status).toBe(502);
  });

  it("IN-04 uma explicação sem números é válida", async () => {
    const resultado = await explain(
      modeloQueResponde("Não fecha porque a saída grande cai cedo de mais."),
      "porquê?",
      FACTOS
    );

    expect(resultado.answer).toBeTruthy();
  });

  it("IN-05 o modelo em baixo é 502, e não 500", async () => {
    const quebrado: LanguageModel = {
      async complete(): Promise<string> {
        throw new Error("connection refused");
      },
      async embed(): Promise<Embedding> {
        throw new Error("não devia ser chamado");
      },
    };

    const erro = await explain(quebrado, "porquê?", FACTOS).catch(
      (e: unknown) => e
    );

    // 502 e não 500: diz a quem pediu que repetir pode resolver e que a culpa
    // não é do pedido dele.
    expect((erro as AppError).status).toBe(502);
    expect((erro as AppError).message).toContain("connection refused");
  });

  it("IN-06 sem factos não se explica", async () => {
    const erro = await explain(
      modeloQueResponde("qualquer coisa"),
      "porquê?",
      []
    ).catch((e: unknown) => e);

    expect((erro as Error).message).toMatch(/facts/i);
  });

  it("IN-07 o prompt leva a pergunta e os factos", async () => {
    let visto: Prompt | null = null;
    const espia: LanguageModel = {
      async complete(prompt: Prompt): Promise<string> {
        visto = prompt;
        return "sem números.";
      },
      async embed(): Promise<Embedding> {
        throw new Error("não devia ser chamado");
      },
    };

    await explain(espia, "porque é que não fecha?", FACTOS);

    const prompt = visto as Prompt | null;
    expect(prompt?.user).toContain("porque é que não fecha?");
    expect(prompt?.user).toContain("pior mês, Fev 2027");
    expect(prompt?.system).toBeTruthy();
  });
});

describe("POST /api/v1/intelligence/explain", () => {
  /**
   * A app é criada sem base de dados nenhuma. Se o `requireSession` deixasse de
   * ser a primeira coisa a acontecer, isto rebentava com «DATABASE_URL is not
   * set» — ou, pior, chegava a chamar o modelo sem sessão.
   */
  const app = () => createApp();

  it("IN-08 sem sessão é 401, e o modelo nunca é chamado", async () => {
    const response = await request(app())
      .post("/api/v1/intelligence/explain")
      .send({ question: "porquê?", facts: FACTOS });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHORIZED");
  });

  it("IN-09 um GET no mesmo caminho também é 401, e não 404", async () => {
    const response = await request(app()).get("/api/v1/intelligence/explain");

    expect(response.status).toBe(401);
  });
});
