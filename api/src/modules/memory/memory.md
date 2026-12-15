# Módulo `memory`

Contrato em [`docs/specs/memory.md`](../../../docs/specs/memory.md). Aqui ficam
as invariantes que não são óbvias ao ler o código.

## As cinco invariantes

**1. `chunks.model` é um predicado, não uma nota.** Vetores de modelos
diferentes não são comparáveis. `searchChunks` filtra por ele, e sem o filtro
trocar o `EMBEDDING_MODEL` corromperia a recuperação em silêncio — os
resultados continuariam a aparecer, ordenados e plausíveis, porque a distância
cosseno entre dois espaços sem relação é um número como qualquer outro. Com o
filtro, os pedaços antigos deixam de ser encontrados, o que se vê.

**2. A contagem e a dimensão são verificadas antes de qualquer
emparelhamento.** `assertEmbedding` corre no serviço e no adaptador. O
consumidor ingénuo faz `texts.map((t, i) => vectors[i])`, e se o modelo
devolvesse os vetores noutra ordem, cada pedaço ficava com o vetor de outro:
nada falha, a busca continua a responder, e os embeddings são imutáveis, por
isso o dano sobrevive à entrega que o causou.

**3. A ordem dos vetores é estrutural, não confiada.** O adaptador do Ollama
pede **um texto por pedido**. Custa uma ida ao modelo por pedaço, e é a troca
certa para uma falha que é invisível e permanente — sem lote, não há ordem de
lote que possa vir trocada.

**4. A chamada ao modelo fica fora da transação.** `chunk → embed →
transação`. Não é uma optimização: uma transação não pode ter um pedido HTTP lá
dentro, e um modelo que leva quatro segundos por pedaço manteria as linhas
trancadas durante o documento inteiro. A consequência visível, e testada, é que
um modelo que falha deixa a base exactamente como estava.

**5. O documento e os pedaços entram juntos.** Um documento sem pedaços é
invisível para a busca mas perfeitamente saudável na listagem — o pior dos dois
estados, porque nada indica que falta algo.

## O que o `content_hash` compra

Ingerir o mesmo texto duas vezes é 409 em vez de um segundo conjunto de
embeddings. Gerar embeddings é a operação cara do sistema, e pagá-la duas vezes
pelos mesmos bytes é o desperdício mais fácil de evitar e o mais difícil de
notar.

O hash é sobre o conteúdo **normalizado** — a mesma forma que o chunker usa —
por isso um texto que difere só nos fins de linha é o mesmo documento. É também
a razão de `normalizeDocument` ter de ser idempotente, e de haver um teste para
isso: se não fosse, o mesmo conteúdo podia produzir dois hashes e passar duas
vezes pela constraint.

A unicidade é por dono. Duas pessoas podem ler o mesmo livro.

## Onde o 768 vive duas vezes

A coluna usa o literal `768` e a fronteira do modelo usa
`EMBEDDING_DIMENSIONS`. Não é descuido: o `drizzle-kit` carrega o schema com um
loader CJS que não resolve imports relativos com extensão `.js`, por isso
importar a constante no schema impede a geração de migrações.

A duplicação está presa por `api/tests/memory/schema.spec.ts`, que compara
`chunks.embedding.getSQLType()` com a constante. Uma coluna de 768 com uma
guarda de 1024 aceitaria vetores que a base recusa; o contrário gravaria
vetores que nunca seriam comparáveis.

## O que não fazer

**Não acrescentar uma terceira operação à `LanguageModel`.** Duas são as que
todos os fornecedores têm. Streaming, chamada de funções e formas de mensagem
com imagens são amarras ao fornecedor que as inspirou (ADR-007).

**Não devolver o `embedding` em projeção nenhuma.** São 768 números que o
chamador não consegue usar para nada e que multiplicam o tamanho de cada
resultado por dez.

**Não pôr o `content` na listagem.** Vinte documentos de duzentos mil
caracteres não são uma página. O comprimento entra, porque é o que o leitor
quer saber sobre o que não está a ver.

**Não lotear os embeddings** sem resolver a ordem de outra forma. Ver a
invariante 3.

**Não reutilizar pedaços entre modelos.** Um `update chunks set model = …` é a
forma mais rápida de produzir uma memória que responde com confiança e está
errada. Mudar de modelo significa reingerir.

**Não interpolar o vetor na consulta.** `searchChunks` passa-o como parâmetro
com cast. Funciona dos dois modos hoje, mas um `sql.raw` com números lá dentro
é o sítio errado onde olhar no dia em que a origem do vetor mudar.

## A recuperação híbrida

`GET /memory/recall` junta as duas metades, e juntá-las obrigou a responder a
uma pergunta que não se podia evitar: **quanto vale um salto por uma relação
contra um ponto de cosseno.**

```
score = similaridade × força × 0,7^saltos
```

O decaimento existe para além da força porque a **força não cai com a
distância**: uma cadeia de cinco arestas de peso 1 tem força 1, igual a uma
cadeia de uma aresta. Peso é confiança numa ligação; decaimento é a distância
custar alguma coisa. São grandezas diferentes.

O 0,7 é uma calibração e está pinada por dois testes: um match perfeito a dois
saltos vale 0,49, logo abaixo de um match directo de 0,5. Quem mudar a
constante parte esses dois testes, e eles dizem-lhe o que o número significava.

Uma entidade alcançada por vários caminhos fica com o **melhor**, nunca com a
soma. Somar premiava o que está densamente ligado independentemente da
relevância — é assim que um nó central acaba no topo de todos os resultados — e
é ilimitado, o que quebraria a comparabilidade com uma similaridade.

A entidade da própria semente nunca é um resultado: a nota sobre o livro é o que
deu match, e devolver o livro como descoberta é circular.

A alcançabilidade de todas as sementes vem numa consulta só, com a raiz
carregada pela recursão. Sem essa coluna, o resultado diz que arestas são
alcançáveis mas não a partir de onde, e as cadeias não se conseguem construir.

## O que falta

Reindexar quando o modelo muda, actualizar um documento (hoje uma versão nova é
um documento novo), ingestão de ficheiros e de URLs. E `complete` ainda não tem
chamador: vem com a interface porque a interface é o ADR. O passo seguinte é o
servidor MCP, que entrega estes resultados a um modelo que explica — e vale
mais agora que o recall devolve uma cadeia e não só um parágrafo.
