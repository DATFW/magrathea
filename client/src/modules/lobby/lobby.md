# Módulo `lobby` — contrato

A direcção está em [`docs/atlas/lobby.md`](../../../../docs/atlas/lobby.md) e a
razão em ADR-009. Aqui fica o contrato do módulo e o que cada fase entrega.

## L1 — o espaço

Chão, luz, sombras, uma personagem que anda, colisão e câmara. Nada acontece lá
dentro ainda: anda-se à volta.

### As decisões desta fase

**Câmara ortográfica em três quartos.** Sem perspectiva: é o que faz sprites
planos parecerem um mundo em vez de cartazes, e mantém as proporções iguais em
todo o ecrã — um frasco na prateleira da esquerda tem de ter o mesmo tamanho que
o da direita, senão a prateleira deixa de se ler de relance, que é a L2 inteira.

**A personagem é pixel-art gerada em código.** Não há dependência de arte, e
valida já a parte difícil da técnica 2.5D: um plano com textura transparente que
recebe luz e **projeta uma sombra recortada**, não um rectângulo. Uma sombra
rectangular por baixo de um boneco denuncia a técnica toda de imediato.

**O motor é puro e vive fora da cena.** `engine/` não importa `three`. Movimento,
colisão e enquadramento são aritmética, e aritmética testa-se sem um browser; o
que fica na cena é o que só existe com GPU.

### As três armadilhas que o motor resolve

**1. A diagonal não anda mais depressa.** Somar as teclas sem normalizar dá
`√2` de velocidade na diagonal — o erro mais antigo do género, e nota-se logo
porque andar na diagonal passa a ser a forma rápida de atravessar o mapa.

**2. O `dt` é limitado.** Um separador em segundo plano devolve um `dt` de
segundos no primeiro frame ao voltar, e a personagem atravessa uma parede sem
tocar nela. `MAX_DELTA` corta isso; o custo é a personagem ficar para trás meio
segundo, que ninguém vê.

**3. O seguimento da câmara é independente do frame-rate.** `lerp(a, b, 0.1)`
por frame dá uma câmara que segue duas vezes mais depressa a 120fps do que a
60fps. A suavização é `1 − e^(−k·dt)`, que dá o mesmo resultado para o mesmo
tempo decorrido, qualquer que seja o número de passos.

### O que a L1 ensinou sobre sprites iluminados

Três descobertas, todas do mesmo género — nada falha e nada avisa:

**1. A luz tem de estar no quadrante oposto ao da câmara.** Com a luz do mesmo
lado, cada sombra cai atrás do seu objeto e fica escondida por ele. As sombras
existem, o render está certo, e não se vê nenhuma.

**2. Um plano billboard não pode ser iluminado.** Virado para a câmara e com a
luz no quadrante oposto, recebe luz pelas costas: `N·L` fica negativo e a face
que se vê mostra só o ambiente. As duas exigências são incompatíveis, e a saída
é a da pixel-art — o sombreado está pintado na textura, não calculado.

**3. `DoubleSide` é o que faz a sombra existir.** Na passagem de sombra a luz vê
a face de trás do plano, que com `FrontSide` é descartada: não se escreve nada
no mapa. O resultado é um objeto com `castShadow: true`, um mapa alocado, uma
luz a projetar, e sombra nenhuma.

A terceira custou caro porque eu dei a sombra como verificada antes de a medir
em isolamento. O que eu media era a variação das lajes do chão, ±18%, que tem a
mesma ordem de grandeza de uma sombra fraca. **A medição que vale é ligar e
desligar o `castShadow` e comparar o mesmo pixel no mesmo frame:** 72 pontos à
volta dos pés não mudavam nada, enquanto um caixote ao lado fazia o chão cair
96%. É o método, e não o olho, que distingue as duas coisas.

### A paleta: noite fria, dourado nas fontes de luz

A primeira tentativa pintou tudo de castanho-dourado e o resultado foi lama.
Aplicar «dourado em destaque» a *tudo* é o mesmo que não ter destaque nenhum.
Num espaço, a identidade lê-se de outra forma: o chão e a luz-chave são frios
(luar), e o dourado é dos candeeiros e das poças que eles fazem no chão.

### Colisão: deslizar, não parar

Um corpo circular contra caixas, resolvido **por eixo**: move em X e resolve a
penetração, move em Z e resolve. É o que faz a personagem deslizar ao longo de
uma parede em vez de encravar nela — e encravar numa parede ao andar na diagonal
é o que faz um espaço parecer hostil.

Não há *pathfinding* nesta fase. Clicar põe um destino e a personagem anda em
linha recta até lá, deslizando no que encontrar. A referência contorna
obstáculos; isso entra quando houver obstáculos que valha a pena contornar.

### Cenários

| # | Dado | Então |
| --- | --- | --- |
| L1-01 | nenhuma tecla | direção `(0, 0)` |
| L1-02 | uma tecla | um vetor unitário no eixo certo |
| L1-03 | duas teclas em diagonal | módulo 1, não `√2` |
| L1-04 | teclas opostas | anulam-se |
| L1-05 | `run` | multiplica a velocidade, não a direção |
| L1-06 | `dt` de 3 segundos | tratado como `MAX_DELTA` |
| L1-07 | `dt` negativo ou `NaN` | passo nulo, sem rebentar |
| L1-08 | um destino a menos de um passo | chega lá exactamente, sem oscilar |
| L1-09 | um corpo livre | move o passo pedido |
| L1-10 | um corpo contra uma caixa de frente | para na face, sem penetrar |
| L1-11 | um corpo contra uma caixa em diagonal | desliza: a componente tangencial sobrevive |
| L1-12 | um corpo dentro de uma caixa | é empurrado para fora pelo lado mais próximo |
| L1-13 | duas caixas num canto | não atravessa nenhuma |
| L1-14 | os limites do mundo | não se sai deles |
| L1-15 | zoom fora do intervalo | preso ao limite |
| L1-16 | o frustum ortográfico | mantém a proporção da janela |
| L1-17 | seguir o alvo em 1 passo vs 10 passos do mesmo tempo | o mesmo resultado |
| L1-18 | o alvo parado | a câmara converge e não oscila |

### Pronto quando

Anda-se à volta do espaço com WASD e com o rato, desliza-se nas paredes, a
câmara segue e faz zoom, a sombra da personagem tem a forma da personagem, e o
quadro mantém-se a 60fps.

**Medido no browser:** 61 fps, 24 chamadas de desenho, 526 triângulos. A sombra
da figura escurece o chão 84% num ponto a 0,6 unidades dos pés, e desaparece
quando o `castShadow` é desligado — que é o teste que prova que é ela.

### Medir fps num painel sem foco

Os 61fps da primeira medição e os 30 da segunda não são uma regressão: o painel
do browser corre a metade da cadência quando não tem foco. A forma de saber é
medir o **próprio `requestAnimationFrame`**, sem o three pelo meio — mediana de
33,3ms com 0,7ms entre o mínimo e o máximo é um metrónomo, e um metrónomo é a
cadência do ambiente. Carga a sério dá dispersão.

Atribuí a queda a *fill rate* e desci a resolução de render por causa disso.
Estava errado, e a mudança ficou — mas pelo motivo certo, que é a estética:
desenhar a meia resolução e ampliar com vizinho mais próximo é o que faz os
pixels serem pixels. A meio caminho, isto era pixel-art renderizada com
suavidade, o pior dos dois mundos.

### Por resolver na L2

A sombra da figura lê-se mal quando ela está perto de um candeeiro: as luzes de
ponto não projetam sombra, por isso enchem a zona que o luar escureceu. A
solução habitual é uma mancha de contacto por baixo da personagem — não entrou
aqui porque a spec de arte proíbe sombras pintadas nos sprites, e as duas
decisões têm de ser tomadas juntas.

### O ponto de inspeção

`window.__lobby` existe em desenvolvimento, com o renderizador, a cena, a
câmara, a luz-chave e a figura. Não é conveniência: as três descobertas acima só
se distinguem umas das outras lendo pixels do chão com uma variável de cada vez
alterada.

## L2 — a barraca faz alguma coisa

O lobby deixa de ser um sítio onde se anda. Um pilar de luz na praça, o aviso
`E` quando se chega perto, e o **livro-razão** com os 66 meses reais lá dentro.

### Os lugares são aritmética

`engine/hotspots.ts` decide qual o lugar mais próximo. Três regras que não são
óbvias e que têm testes:

**A fronteira pertence ao lugar.** Com `<` em vez de `<=`, o aviso pisca junto
à borda e quem joga não percebe porquê.

**A proximidade é a distância, não a sobra de raio.** Um lugar enorme cuja
borda calha ao lado não pode ganhar a um lugar pequeno em que se está
praticamente em cima.

**O desempate é pelo id.** Dois lugares à mesma distância trocavam de aviso a
cada frame conforme a ordem da lista.

### O aviso só muda na mudança

A cena avalia o lugar mais próximo a cada frame, mas só chama o React quando o
resultado **muda**. Chamar sempre punha a interface a redesenhar sessenta vezes
por segundo por causa de um aviso igual ao anterior.

### Os números são os mesmos números

O painel lê `usePlan()`, o mesmo motor que as páginas usam. Não há segunda
fonte, não há cópia, e um ajuste feito num sítio aparece no outro — que é a
razão de o motor ser puro e viver em `shared/`.

### Uma tabela, de propósito

A prateleira da barraca vai mostrar a forma do plano de relance; o livro-razão
responde «quanto foi exactamente em Novembro?», e para isso nada bate uma
grelha com números alinhados. É a divisão que a ADR-009 fixou: sem páginas, com
painéis.

## Fases seguintes

L2 a barraca, L3 o livro-razão, L4 o assistente e a superfície, L5 a estante e o
quadro de fios. Em [`docs/atlas/lobby.md`](../../../../docs/atlas/lobby.md).
