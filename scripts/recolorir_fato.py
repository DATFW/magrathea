"""Tinge o fato de uma folha de personagem, sem lhe tocar na pele nem no cabelo.

    python -I scripts/recolorir_fato.py --ver
    python -I scripts/recolorir_fato.py --escrever

O guarda-roupa tem seis peças e o `folha_gerada.py` só trouxe uma. Três
dessas seis são a mesma pessoa com o fato de outra cor — e uma cor não se
desenha outra vez, tinge-se. É isto.

## Como é que ele sabe o que é fato

Pela temperatura da cor, e não por uma lista de píxeis. Nesta arte a pessoa
está feita de dois mundos: a pele, o cabelo e a barba são quentes (o
vermelho acima do azul), e o fato é frio (o azul acima do vermelho). A
separação é limpa — o castanho mais frio da folha tem ainda 25 de vermelho a
mais do que de azul, e o cinzento mais morno do fato tem 9 de azul a mais.

O contorno quase preto fica de fora pelo limiar de brilho: é frio, mas tão
escuro que tingi-lo não muda nada e arriscaria a silhueta.

## O que se preserva

**O valor.** Tinge-se o tom e a saturação; o claro-escuro é o que dá volume
à figura e é o que o desenho original acertou. Mudar-lhe o valor é apagar as
dobras do casaco e ficar com uma mancha da cor nova.
"""

from __future__ import annotations

import argparse
import colorsys
from pathlib import Path

try:
    from PIL import Image
except ImportError:  # pragma: no cover - a mensagem é o teste
    raise SystemExit("falta a Pillow: pip install pillow")

RAIZ = Path(__file__).resolve().parent.parent
PASTA = RAIZ / "client" / "public" / "assets" / "personagem"
BASE = "avatar-gerado"

# Quão frio tem de ser um píxel para ser fato, e quão claro para valer a pena.
FRIO = 6
ESCURO = 20


class Fato:
    """Uma cor de fato: para onde vai o tom, e o que acontece à saturação.

    O `valor` existe para um caso só e é o castanho. Tingir à mesma
    luminosidade punha o fato no mesmo claro-escuro do cabelo e da barba, que
    são castanhos, e a figura passava a ser uma mancha só com uma cara ao
    meio. Dois décimos mais escuro chega para a separar.
    """

    def __init__(self, tom: float, saturacao: float = 1.0, valor: float = 1.0):
        self.tom = tom / 360
        self.saturacao = saturacao
        self.valor = valor

    def __call__(self, r: int, g: int, b: int) -> tuple[int, int, int]:
        _, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        s = min(1.0, s * self.saturacao)
        v = min(1.0, v * self.valor)
        return tuple(round(c * 255) for c in colorsys.hsv_to_rgb(self.tom, s, v))


FATOS = {
    # O azul do original é um azul-ardósia lavado. Este é azul a sério: o
    # mesmo tom, com a saturação a dobrar.
    "avatar-azul-gerado": Fato(214, saturacao=2.0),
    # Um castanho de tabaco, mais quente do que o cabelo e mais escuro, para
    # que a cabeça não se funda nos ombros.
    "avatar-castanho-gerado": Fato(28, saturacao=1.9, valor=0.8),
}


def e_fato(r: int, g: int, b: int) -> bool:
    return b - r >= FRIO and max(r, g, b) >= ESCURO


def tingir(im: Image.Image, fato: Fato) -> Image.Image:
    saida = im.copy()
    px = saida.load()
    for y in range(saida.height):
        for x in range(saida.width):
            r, g, b, a = px[x, y]
            if a and e_fato(r, g, b):
                px[x, y] = (*fato(r, g, b), a)
    return saida


def previsualizar(folhas: dict[str, Image.Image], destino: Path, escala: int = 4) -> None:
    """As folhas lado a lado, para se ver se as cores se distinguem."""
    nomes = list(folhas)
    larg = sum(folhas[n].width for n in nomes)
    alt = max(folhas[n].height for n in nomes)
    tira = Image.new("RGBA", (larg, alt), (46, 68, 46, 255))
    x = 0
    for n in nomes:
        tira.alpha_composite(folhas[n], (x, 0))
        x += folhas[n].width
    tira.convert("RGB").resize((larg * escala, alt * escala), Image.NEAREST).save(destino)


def principal() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--base", default=BASE, help=f"a folha a tingir (omissão: {BASE})")
    p.add_argument("--escrever", action="store_true", help="escreve as folhas; sem isto só a pré-visualização")
    p.add_argument("--ver", type=Path, default=None, metavar="FICHEIRO", help="onde pôr a pré-visualização")
    a = p.parse_args()

    origem = PASTA / f"{a.base}.png"
    if not origem.exists():
        raise SystemExit(f"não encontrei {origem}")
    im = Image.open(origem).convert("RGBA")

    feitas = {a.base: im}
    for nome, fato in FATOS.items():
        feitas[nome] = tingir(im, fato)

    if a.ver:
        previsualizar(feitas, a.ver)
        print(f"pré-visualização: {a.ver}")

    if a.escrever:
        for nome, folha in feitas.items():
            if nome == a.base:
                continue
            folha.save(PASTA / f"{nome}.png")
            print(f"escrito: {PASTA / f'{nome}.png'}")
    else:
        print("nada escrito: falta --escrever")


if __name__ == "__main__":
    principal()
