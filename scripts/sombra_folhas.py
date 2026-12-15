# -*- coding: utf-8 -*-
"""
Monta as folhas de animacao da sombra no formato que o cliente espera.

    python -I scripts/sombra_folhas.py

O renderizador de companheiros le uma grelha de `columns` por `rows`, onde as
oito linhas sao as oito direccoes (direita, baixo-direita, baixo, ... pela
ordem em `DIRECTION_ROWS`). A sombra tem as oito linhas iguais, e isso e uma
decisao e nao uma poupanca: **uma sombra olha sempre para ti**. Dar-lhe uma
nuca seria dar-lhe um lado que nao esta a ver-te, e o que ela e, e o que esta
sempre a ver.

As quatro animacoes saem dos mesmos quatro quadros, com velocidades
diferentes, menos a de dormir, que tem os olhos fechados e vem do seu proprio
ficheiro.
"""
from pathlib import Path
import subprocess
import sys

RAIZ = Path(__file__).resolve().parent.parent
ASEPRITE = Path(r"C:/Program Files/Aseprite/Aseprite.exe")
TMP = RAIZ / "art" / "sombra"
DESTINO = RAIZ / "client" / "public" / "assets" / "buddies" / "sombra"
LADO = 24
LINHAS = 8


def tiras(aseprite: Path, saida: Path) -> None:
    subprocess.run(
        [str(ASEPRITE), "-b", str(aseprite), "--sheet", str(saida),
         "--sheet-type", "horizontal"],
        check=True, capture_output=True,
    )


def grelha(tira_png: Path, destino: Path, colunas: int, linhas: int) -> None:
    from PIL import Image
    tira = Image.open(tira_png).convert("RGBA")
    quadros = [tira.crop((i * LADO, 0, (i + 1) * LADO, LADO))
               for i in range(tira.width // LADO)]
    folha = Image.new("RGBA", (colunas * LADO, linhas * LADO), (0, 0, 0, 0))
    for linha in range(linhas):
        for coluna in range(colunas):
            folha.paste(quadros[coluna % len(quadros)], (coluna * LADO, linha * LADO))
    destino.parent.mkdir(parents=True, exist_ok=True)
    folha.save(destino)
    print(f"{destino.name}: {colunas}x{linhas}")


def main() -> int:
    if not ASEPRITE.exists():
        print(f"nao encontrei o Aseprite em {ASEPRITE}", file=sys.stderr)
        return 1

    acordada = TMP / "_tiras-acordada.png"
    adormecida = TMP / "_tiras-adormecida.png"
    tiras(TMP / "sombra.aseprite", acordada)
    tiras(TMP / "sombra-dorme.aseprite", adormecida)

    grelha(acordada, DESTINO / "Walk-Anim.png", 4, LINHAS)
    grelha(acordada, DESTINO / "Idle-Anim.png", 4, LINHAS)
    grelha(acordada, DESTINO / "Hop-Anim.png", 4, LINHAS)
    grelha(adormecida, DESTINO / "Sleep-Anim.png", 2, 1)

    acordada.unlink(missing_ok=True)
    adormecida.unlink(missing_ok=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
