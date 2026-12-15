# auth

Sessões Bearer opacas. Spec: `../../../docs/specs/auth.md`.

- `credentials.ts` — peças puras: gerar token, resumir, bcrypt, parsing do
  cabeçalho. Sem Express e sem base de dados, por isso testável sem Docker.
- `auth.schemas.ts` — Zod. O comprimento da palavra-passe é medido em **bytes**.
- `auth.repository.ts` — Drizzle. A expiração entra no predicado da procura.
- `auth.service.ts` — política: emissão, verificação, revogação.
- `user-response.dto.ts` — projeção pública. Nunca o hash, nunca um token fora
  das duas respostas de emissão.
- `../../middlewares/require-session.ts` — substituiu o `resolveActor`.

Entradas: `POST /auth/register`, `POST /auth/login`, `GET /auth/me`,
`DELETE /auth/session`.

## Invariantes que não são óbvias no código

**O token nunca é guardado.** A tabela tem o resumo SHA-256. SHA e não bcrypt
porque o token já tem 256 bits de entropia — não há nada para forçar à bruta, e
um hash lento seria pago em cada pedido autenticado.

**O bcrypt trunca aos 72 bytes.** É comportamento do algoritmo e não se
corrige; corrige-se na entrada. `api/tests/auth/credentials.spec.ts` demonstra a
truncagem a acontecer, para que ninguém «simplifique» o limite sem perceber o
que estava a segurar. Um acento conta dois bytes, por isso a medida é em bytes
e não em caracteres.

**Email desconhecido e palavra-passe errada dão a mesma resposta** — e o mesmo
custo. Sem conta, verifica-se na mesma contra um hash descartável: sem isso, o
caminho «não existe» responderia muito mais depressa e a diferença de tempo
diria quem tem conta.

**Um login não invalida as outras sessões.** A mesma pessoa usa telemóvel e
portátil. A revogação é explícita.

**A expiração está no predicado SQL**, não numa comparação depois da leitura.
Assim não há caminho em que alguém se esqueça de a comparar com o relógio.

**A sessão é verificada antes do corpo.** Um pedido sem sessão com um corpo
inválido é 401 e não 400 — senão o 400 diria a quem não está autenticado que a
rota existe e que forma espera.

Testes: `../../../tests/auth/credentials.spec.ts` e `auth.spec.ts` correm sem
dependências; `auth.int.spec.ts` precisa do PostgreSQL em Docker.
