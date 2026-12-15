/** Configuração do processo, lida uma vez no arranque. */
export const env = {
  port: Number(process.env.PORT ?? 3001),
  nodeEnv: process.env.NODE_ENV ?? "development",
  /** Pasta do cliente compilado, servida pela mesma app. */
  clientDir: process.env.CLIENT_DIR ?? "dist/public",
  /**
   * Ligação à base de dados da aplicação.
   *
   * Não tem valor por omissão de propósito: um URL por omissão é como uma
   * corrida de testes acaba a escrever na base errada. O pool é preguiçoso, por
   * isso a ausência só se faz sentir no primeiro pedido que precise dela.
   */
  databaseUrl: process.env.DATABASE_URL,
  /**
   * Modelo local, atrás da interface `LanguageModel`.
   *
   * Sem valor por omissão, pela mesma razão do URL da base: um `localhost`
   * assumido é como um teste acaba a chamar o que estiver a atender naquela
   * porta. A instância é preguiçosa, por isso a ausência só se sente no
   * primeiro pedido que precise do modelo.
   */
  ollamaUrl: process.env.OLLAMA_URL,
  /** Gravado em cada vetor: vetores de modelos diferentes não são comparáveis. */
  embeddingModel: process.env.EMBEDDING_MODEL,
} as const;
