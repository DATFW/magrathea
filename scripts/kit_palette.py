"""Extrai a paleta do kit 3D, para a personagem nascer da cor do mundo.

    python -I scripts/kit_palette.py

Porque é que isto existe: a paleta que a cadeia de arte usava era a do atlas 2D
«Tiny Town», que saiu do projeto quando o chão e os edifícios passaram a vir do
kit 3D. Gerar uma personagem contra uma paleta que já não está em lado nenhum é
a forma mais certa de ela parecer colada por cima — foi esse o defeito da
primeira tentativa, e não se repete por distracção.

A paleta sai do `colormap.png` do próprio kit, que é um atlas de quadrados de
cor chapada. Os quadrados ocupam milhares de pixels cada um; tudo o que tiver
menos do que isso é anti-aliasing de borda entre quadrados e não é cor da
paleta.
"""

from __future__ import annotations

from collections import Counter
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
ATLAS = RAIZ / "client" / "public" / "assets" / "kit" / "Textures" / "colormap.png"
DESTINO = RAIZ / "art" / "palette"

# Um quadrado do atlas mede cerca de 64×64 = 4096 pixels. Metade disso deixa
# passar os quadrados e corta as bordas, que têm dezenas de pixels.
MINIMO = 1500


def extrair() -> list[tuple[int, int, int]]:
    img = Image.open(ATLAS).convert("RGB")
    contagem = Counter(img.getdata())

    cores = [cor for cor, n in contagem.items() if n >= MINIMO]

    # Ordenadas por matiz e depois por claridade: uma paleta ordenada ao acaso
    # é ilegível para quem a abre no Aseprite para escolher uma cor.
    def chave(c: tuple[int, int, int]) -> tuple[float, float]:
        r, g, b = (v / 255 for v in c)
        maximo, minimo = max(r, g, b), min(r, g, b)
        luz = (maximo + minimo) / 2
        if maximo == minimo:
            return (-1.0, luz)
        d = maximo - minimo
        if maximo == r:
            h = ((g - b) / d) % 6
        elif maximo == g:
            h = (b - r) / d + 2
        else:
            h = (r - g) / d + 4
        return (h / 6, luz)

    return sorted(cores, key=chave)


def gravar(cores: list[tuple[int, int, int]]) -> None:
    DESTINO.mkdir(parents=True, exist_ok=True)

    gpl = DESTINO / "kit.gpl"
    linhas = ["GIMP Palette", "Name: Magrathea kit (Kenney Fantasy Town, CC0)", "#"]
    for r, g, b in cores:
        linhas.append(f"{r:3d} {g:3d} {b:3d}\t#{r:02x}{g:02x}{b:02x}")
    gpl.write_text("\n".join(linhas) + "\n", encoding="utf-8")

    # A tira: é o que a PixelLab recebe como `color_image` para impor a paleta.
    tira = Image.new("RGB", (len(cores), 1))
    tira.putdata(cores)
    tira = tira.resize((len(cores) * 8, 8), Image.NEAREST)
    tira.save(DESTINO / "kit.png")

    print(f"  {len(cores)} cores")
    print(f"  {gpl.relative_to(RAIZ)}")
    print(f"  {(DESTINO / 'kit.png').relative_to(RAIZ)}")


if __name__ == "__main__":
    if not ATLAS.exists():
        raise SystemExit(f"atlas nao encontrado em {ATLAS}")
    gravar(extrair())
