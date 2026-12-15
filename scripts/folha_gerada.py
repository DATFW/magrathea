"""Traz uma folha de personagem gerada fora do Aseprite para o jogo.

    python -I scripts/folha_gerada.py art/personagem/gerado.png
    python -I scripts/folha_gerada.py art/personagem/gerado.png --id avatar
    python -I scripts/folha_gerada.py art/personagem/gerado.png --ver

O jogo lê folhas de 4×4 — quatro direcções em linhas (sul, oeste, este,
norte) e quatro passos em colunas, 32 píxeis por quadro, sem vão, a começar
no canto. É o `GRELHA_ATLAS` do `client/src/lofi/trainers.js`.

O que sai de um gerador quase nunca está nesse formato: vem ampliado para se
ver bem, com fundo opaco, com as figuras centradas em células que nem sequer
são quadradas. Este script faz a ponte, e faz **só** isso:

1. **Descobre a ampliação.** Arte de píxeis ampliada tem blocos iguais; o
   comprimento desses blocos, em linhas e colunas, tem um máximo divisor
   comum que é o factor. Reduz-se por aí, e não por interpolação: reduzir uma
   figura de píxeis com uma média de cores dá uma mancha desfocada que depois
   não se consegue limpar.
2. **Tira o fundo.** A cor dos cantos, e o que estiver perto dela, passa a
   transparente.
3. **Reparte em 4×4** e recorta cada figura pelo que lá está.
4. **Assenta todas na mesma linha de chão.** Esta é a que importa para o
   mundo: se cada quadro tiver a figura a uma altura, a pessoa flutua e
   mergulha enquanto anda. A linha é a do quadro mais baixo de todos.

O que este script não faz: não inventa quadros que faltem, não roda a figura,
e não decide por nós se a folha presta. Por isso o `--ver` escreve uma
pré-visualização ampliada ao lado, para se olhar antes de substituir seja o
que for.
"""

from __future__ import annotations

import argparse
import math
from pathlib import Path

try:
    from PIL import Image
except ImportError:  # pragma: no cover - a mensagem é o teste
    raise SystemExit("falta a Pillow: pip install pillow")

RAIZ = Path(__file__).resolve().parent.parent
DESTINO = RAIZ / "client" / "public" / "assets" / "personagem"

QUADRO = 32       # o lado de um quadro, como o motor o lê
COLUNAS = 4       # os passos
LINHAS = 4        # sul, oeste, este, norte
TOLERANCIA = 24   # quanto é que uma cor pode afastar-se do fundo e ainda ser fundo
CORES = 32        # a palete a que se reduz uma folha recodificada


def fator_de_ampliacao(im: Image.Image, maximo: int = 64) -> int:
    """O tamanho do bloco com que a arte foi ampliada, ou 1.

    Mede-se pelos cortes: as colunas onde a imagem muda de uma para a
    seguinte. Numa imagem ampliada k vezes, esses cortes caem todos em
    múltiplos de k, e o mesmo nas linhas.
    """
    px = im.convert("RGBA").load()
    larg, alt = im.size

    def cortes(n: int, muda) -> list[int]:
        return [i for i in range(1, n) if muda(i)]

    def muda_coluna(x: int) -> bool:
        return any(px[x, y] != px[x - 1, y] for y in range(0, alt, max(1, alt // 64)))

    def muda_linha(y: int) -> bool:
        return any(px[x, y] != px[x, y - 1] for x in range(0, larg, max(1, larg // 64)))

    todos = cortes(larg, muda_coluna) + cortes(alt, muda_linha)
    if not todos:
        return 1
    k = 0
    for c in todos:
        k = math.gcd(k, c)
        if k == 1:
            return 1
    return max(1, min(k, maximo))


def reduzir(im: Image.Image, k: int) -> Image.Image:
    """Reduz k vezes ficando com um píxel de cada bloco, sem média nenhuma."""
    if k <= 1:
        return im
    larg, alt = im.size
    saida = Image.new("RGBA", (larg // k, alt // k))
    origem, destino = im.convert("RGBA").load(), saida.load()
    for y in range(saida.height):
        for x in range(saida.width):
            destino[x, y] = origem[x * k + k // 2, y * k + k // 2]
    return saida


def periodo_dominante(im: Image.Image, lo: float = 3.0, hi: float = 24.0) -> float:
    """O tamanho do píxel original, medido mesmo numa imagem recodificada.

    O `fator_de_ampliacao` só funciona quando os blocos estão intactos. Uma
    folha que passou por um JPEG, uma pré-visualização ou um redimensionamento
    não inteiro chega aqui com quarenta mil cores e sem fronteiras nítidas —
    e foi isso que veio da primeira folha gerada.

    O que sobrevive a tudo isso é o **ritmo**: as bordas continuam a cair em
    múltiplos do píxel original, mesmo esborratadas. Mede-se somando a força
    de borda por coluna e por linha e procurando o período que melhor explica
    esse sinal (uma transformada de Fourier de um termo só, por período).
    """
    px = im.convert("RGB").load()
    larg, alt = im.size
    fx = [0.0] * larg
    fy = [0.0] * alt
    for y in range(0, alt, 2):
        for x in range(1, larg):
            fx[x] += sum(abs(a - b) for a, b in zip(px[x, y], px[x - 1, y]))
    for x in range(0, larg, 2):
        for y in range(1, alt):
            fy[y] += sum(abs(a - b) for a, b in zip(px[x, y], px[x, y - 1]))

    def melhor(f: list[float]) -> float:
        total = max(sum(f), 1e-9)
        alvo, forca = lo, -1.0
        p = lo
        while p <= hi:
            c = sum(v * math.cos(2 * math.pi * i / p) for i, v in enumerate(f))
            sn = sum(v * math.sin(2 * math.pi * i / p) for i, v in enumerate(f))
            q = math.hypot(c, sn) / total
            if q > forca:
                forca, alvo = q, p
            p += 0.02
        return alvo

    return (melhor(fx) + melhor(fy)) / 2


def nativo_provavel(im: Image.Image, periodo: float) -> tuple[int, int] | None:
    """O tamanho nativo mais perto do período medido que dê uma grelha inteira.

    Exige que as duas dimensões e as quatro células saiam números inteiros: é
    o que separa um palpite de uma medida. Da folha de 1536×1024 com píxeis de
    6,4 sai 240×160, células de 60×40 — e de nenhum outro candidato perto.
    """
    larg, alt = im.size
    melhor = None
    # A ampliação não tem de ser inteira — a desta folha era 6,4 — mas a folha
    # nativa tem de ser: largura e altura inteiras, e ambas divisíveis pela
    # grelha. É isso que separa uma medida de um palpite.
    for nl in range(COLUNAS * 4, larg + 1, COLUNAS):
        k = larg / nl
        na = alt / k
        if abs(na - round(na)) > 1e-6:
            continue
        na = round(na)
        if na % LINHAS:
            continue
        erro = abs(k - periodo)
        if erro < 1.2 and (melhor is None or erro < melhor[0]):
            melhor = (erro, (nl, na))
    return melhor[1] if melhor else None


def reamostrar(im: Image.Image, larg: int, alt: int) -> Image.Image:
    """Reduz escolhendo o píxel do meio de cada bloco, com blocos fraccionários."""
    origem = im.convert("RGBA").load()
    ow, oh = im.size
    saida = Image.new("RGBA", (larg, alt))
    destino = saida.load()
    for y in range(alt):
        sy = min(oh - 1, int((y + 0.5) * oh / alt))
        for x in range(larg):
            destino[x, y] = origem[min(ow - 1, int((x + 0.5) * ow / larg)), sy]
    return saida


def tirar_fundo(im: Image.Image, tolerancia: int = TOLERANCIA) -> Image.Image:
    """O que for da cor dos cantos passa a transparente."""
    im = im.convert("RGBA")
    px = im.load()
    larg, alt = im.size
    cantos = [px[0, 0], px[larg - 1, 0], px[0, alt - 1], px[larg - 1, alt - 1]]
    fundo = max(set(cantos), key=cantos.count)
    perto = lambda c: sum(abs(a - b) for a, b in zip(c[:3], fundo[:3])) <= tolerancia
    for y in range(alt):
        for x in range(larg):
            if px[x, y][3] and perto(px[x, y]):
                px[x, y] = (0, 0, 0, 0)
    return im


def tirar_halo(im: Image.Image, fundo_tol: int = TOLERANCIA, voltas: int = 2) -> Image.Image:
    """Come a franja que o fundo deixa.

    Uma folha recodificada tem, à volta da figura, píxeis a meio caminho entre
    ela e o fundo. Passam no corte da cor porque já não são verdes que chegue,
    e ficam como um halo esverdeado que se vê contra a relva do jogo. Aqui
    morrem os que ainda puxam para o fundo **e** tocam no vazio: o critério
    duplo é o que impede isto de roer o desenho por dentro.
    """
    im = im.convert("RGBA")
    larg, alt = im.size
    for _ in range(voltas):
        px = im.load()
        condenados = []
        for y in range(alt):
            for x in range(larg):
                c = px[x, y]
                if not c[3]:
                    continue
                vizinho_vazio = any(
                    not px[x + dx, y + dy][3]
                    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1))
                    if 0 <= x + dx < larg and 0 <= y + dy < alt
                )
                if not vizinho_vazio:
                    continue
                # puxa para o verde do fundo: mais verde do que vermelho e do que azul
                if c[1] > c[0] + 10 and c[1] > c[2] + 10:
                    condenados.append((x, y))
        if not condenados:
            break
        for x, y in condenados:
            px[x, y] = (0, 0, 0, 0)
    return im


def menos_cores(im: Image.Image, quantas: int) -> Image.Image:
    """Reduz a palete, mantendo o recorte.

    Uma folha que passou por uma recodificação traz milhares de cores, e isso
    não é arte de píxeis — é uma fotografia de arte de píxeis. Reduzir a
    palete devolve-lhe as superfícies chapadas; o recorte faz-se à parte,
    porque a quantização do Pillow mistura o alfa com a cor e deixa a figura
    com a borda meio comida.
    """
    if quantas <= 0:
        return im
    im = im.convert("RGBA")
    alfa = im.getchannel("A")
    cores = im.convert("RGB").quantize(colors=quantas, method=Image.MEDIANCUT, dither=Image.NONE)
    saida = cores.convert("RGB").convert("RGBA")
    saida.putalpha(alfa)
    return saida


def caixa(celula: Image.Image):
    """O rectângulo do que não é transparente, ou None."""
    return celula.getbbox()


def cabeca(celula: Image.Image, b) -> float:
    """Onde está o centro da cabeça, em x, dentro da célula.

    É o centro de massa do terço de cima da figura. Serve de **âncora**: é a
    parte que não baloiça. Os braços e as pernas abrem e fecham a cada passo,
    e por isso o centro da caixa inteira passeia; a cabeça fica onde está. Num
    perfil o cabelo e o nariz empurram-na para um lado, mas empurram-na o
    mesmo em todos os quadros daquela linha, e o que faz tremer uma figura a
    andar é a diferença entre quadros, não um desvio constante.
    """
    px = celula.load()
    ate = b[1] + max(1, (b[3] - b[1]) // 3)
    soma = conta = 0
    for y in range(b[1], ate):
        for x in range(b[0], b[2]):
            if px[x, y][3] > 128:
                soma += x
                conta += 1
    return soma / conta if conta else (b[0] + b[2] - 1) / 2


def montar(im: Image.Image, quadro: int = QUADRO) -> tuple[Image.Image, list[str]]:
    """A folha do jogo, e o que houver a dizer sobre ela."""
    avisos: list[str] = []
    larg, alt = im.size
    cl, al = larg // COLUNAS, alt // LINHAS

    celulas, caixas = [], []
    for linha in range(LINHAS):
        for coluna in range(COLUNAS):
            c = im.crop((coluna * cl, linha * al, (coluna + 1) * cl, (linha + 1) * al))
            celulas.append(c)
            caixas.append(caixa(c))

    cheias = [b for b in caixas if b]
    if not cheias:
        raise SystemExit("a folha está vazia depois de tirar o fundo: a cor dos cantos não era o fundo?")
    if len(cheias) < len(caixas):
        avisos.append(f"{len(caixas) - len(cheias)} quadros vazios")

    altura = max(b[3] - b[1] for b in cheias)
    largura = max(b[2] - b[0] for b in cheias)
    if altura > quadro or largura > quadro:
        avisos.append(f"as figuras medem {largura}x{altura} e o quadro e {quadro}: foram encolhidas")

    escala = min(1.0, quadro / max(altura, largura))
    folha = Image.new("RGBA", (quadro * COLUNAS, quadro * LINHAS))

    # O chão: todas as figuras assentes na mesma linha, que é o que impede a
    # pessoa de flutuar e mergulhar enquanto anda.
    #
    # Com uma excepção, e é o contrário do que parece: um ciclo de passo bem
    # desenhado levanta o corpo um ou dois píxeis nos quadros do meio, e é
    # isso que faz andar em vez de deslizar. Se as diferenças dentro de uma
    # linha couberem nisso, são o salto do passo e ficam; se forem maiores, é
    # o gerador a pôr a figura onde calha, e aí alinha-se tudo.
    #
    # O chão é **de cada linha**, e não da folha toda. Entre linhas não há
    # salto nenhum a preservar: são quatro vistas da mesma pessoa de pé, e
    # duas delas virem dois píxeis mais acima quer dizer que a pessoa levita
    # de costas. Dentro da linha é que o passo existe.
    base = quadro - 1
    chaos, ciclos = {}, {}
    for linha in range(LINHAS):
        fundos = [caixas[linha * COLUNAS + c][3] for c in range(COLUNAS) if caixas[linha * COLUNAS + c]]
        if not fundos:
            continue
        chaos[linha] = max(fundos)
        salto = max(fundos) - min(fundos)
        ciclos[linha] = salto <= 2
        if not ciclos[linha]:
            avisos.append(f"linha {linha}: os quadros variavam {salto}px de altura, alinhados pelo chão")
    entre = max(chaos.values()) - min(chaos.values()) if chaos else 0
    if entre:
        avisos.append(f"as linhas assentavam a alturas diferentes ({entre}px): cada uma foi posta no chão")

    # Ao centro em dois tempos, e cada um corrige o que o outro não vê.
    #
    # **Primeiro os quadros uns pelos outros**, pela cabeça (ver `cabeca`). Um
    # gerador não desenha os quatro passos no mesmo sítio da célula: nesta
    # folha a figura vinha 6 píxeis mais à esquerda a cada quadro, e o motor
    # põe o boneco onde a pessoa está — o desvio dentro do quadro soma-se a
    # isso e via-se a pessoa a derrapar de lado a cada passo e a saltar para
    # trás no fim do ciclo.
    #
    # **Depois a linha inteira**, pela caixa do que lá ficou. Centrar cada
    # quadro por si pela sua própria caixa era o erro simétrico: o nariz de um
    # perfil ou um braço esticado alarga a caixa daquele quadro, o centro
    # muda, e o corpo salta de lado na mesma. Alinhados entre si, os quatro
    # movem-se como um só e é esse conjunto que se centra.
    for linha in range(LINHAS):
        indices = [linha * COLUNAS + c for c in range(COLUNAS) if caixas[linha * COLUNAS + c]]
        if not indices:
            continue

        ancoras = {i: cabeca(celulas[i], caixas[i]) for i in indices}
        comum = sum(ancoras.values()) / len(ancoras)
        junta = {i: round(comum - ancoras[i]) for i in indices}

        esq = min(caixas[i][0] + junta[i] for i in indices)
        dir_ = max(caixas[i][2] + junta[i] for i in indices)
        desvio = (quadro - round((dir_ - esq) * escala)) // 2 - round(esq * escala)

        for c in range(COLUNAS):
            i = linha * COLUNAS + c
            b = caixas[i]
            if not b:
                continue
            fig = celulas[i].crop(b)
            if escala < 1.0:
                fig = fig.resize((max(1, round(fig.width * escala)),
                                  max(1, round(fig.height * escala))), Image.NEAREST)
            x = max(0, min(quadro - fig.width, round((b[0] + junta[i]) * escala) + desvio))
            levanta = round((chaos[linha] - b[3]) * escala) if ciclos[linha] else 0
            y = max(0, base - levanta - fig.height + 1)
            folha.alpha_composite(fig, (c * quadro + x, linha * quadro + y))

    return folha, avisos


def previsualizar(folha: Image.Image, destino: Path, escala: int = 6) -> None:
    fundo = Image.new("RGBA", folha.size, (46, 68, 46, 255))
    fundo.alpha_composite(folha)
    fundo.convert("RGB").resize((folha.width * escala, folha.height * escala), Image.NEAREST).save(destino)


def principal() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("origem", type=Path, help="a folha gerada")
    p.add_argument("--id", default=None, help="o visual que fica com ela (p. ex. avatar); sem isto só escreve a pré-visualização")
    p.add_argument("--quadro", type=int, default=QUADRO, help=f"o lado de um quadro (omissão: {QUADRO})")
    p.add_argument("--ver", action="store_true", help="escreve a pré-visualização ampliada ao lado")
    p.add_argument("--nativo", default=None, metavar="LARGxALT",
                   help="o tamanho da folha original, se o medidor não lhe acertar (p. ex. 240x160)")
    p.add_argument("--fundo", type=int, default=TOLERANCIA,
                   help=f"quanto é que uma cor se pode afastar do fundo e ainda ser fundo (omissão: {TOLERANCIA})")
    p.add_argument("--cores", type=int, default=CORES,
                   help=f"a quantas cores reduzir a palete; 0 não reduz (omissão: {CORES})")
    a = p.parse_args()

    if not a.origem.exists():
        raise SystemExit(f"não encontrei {a.origem}")

    im = Image.open(a.origem).convert("RGBA")
    original = im.size

    if a.nativo:
        larg, alt = (int(n) for n in a.nativo.lower().split("x"))
        im, como = reamostrar(im, larg, alt), f"reduzida para {larg}x{alt} (dito)"
    else:
        k = fator_de_ampliacao(im)
        if k > 1:
            im, como = reduzir(im, k), f"ampliada {k}× (blocos intactos)"
        else:
            periodo = periodo_dominante(im)
            nativo = nativo_provavel(im, periodo)
            if not nativo:
                raise SystemExit(
                    f"não percebi a grelha: o píxel parece medir {periodo:.2f} e nenhum tamanho "
                    "inteiro bate certo. Diz-mo com --nativo LARGxALT."
                )
            im = reamostrar(im, *nativo)
            como = f"píxel de {periodo:.2f}, reduzida para {nativo[0]}x{nativo[1]}"

    im = menos_cores(tirar_halo(tirar_fundo(im, a.fundo), a.fundo), a.cores)
    folha, avisos = montar(im, a.quadro)

    print(f"origem: {original[0]}x{original[1]}, {como}")
    for aviso in avisos:
        print(f"  aviso: {aviso}")

    if a.ver or not a.id:
        pre = a.origem.with_name(a.origem.stem + "-pre.png")
        previsualizar(folha, pre)
        print(f"pré-visualização: {pre}")

    if a.id:
        destino = DESTINO / f"{a.id}.png"
        folha.save(destino)
        print(f"escrito: {destino}")


if __name__ == "__main__":
    principal()
