# Módulo health

**Dono:** API do plano financeiro.

Sonda de vida do serviço. É a única operação pública da API: não lê base de
dados, não toca em dados do utilizador e não revela nada privado.

- `GET /api/v1/health` → `200 { status, uptimeSeconds }`

Existe para provar a espinha da aplicação ponta a ponta — composição, ordem
dos middlewares, forma de resposta e handler de erros — antes de haver
persistência. Quando a API passar a depender de Postgres, esta rota continua a
responder sem a base de dados; uma sonda que morre com a BD não distingue
"serviço em baixo" de "base de dados em baixo".

**Dependências permitidas:** nenhuma. **Testes:** `api/tests/health.spec.ts`.
