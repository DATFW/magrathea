"""Gera arte do lobby na PixelLab, contra a folha de especificação.

    python -I scripts/pixellab.py --listar
    python -I scripts/pixellab.py mercador jogador
    python -I scripts/pixellab.py --todas --forcar

A chave vem de `PIXELLAB_API_KEY`, lida do `.env` (que está no `.gitignore`).
Nunca é escrita no ecrã nem em ficheiro nenhum.

Porque é que isto existe em vez de se pedir as peças à mão: a folha de
especificação em `docs/atlas/lobby-assets.md` fixa projecção, escala, paleta e
regras de aceitação, e um pedido escrito à mão acerta numas e falha noutras.
Aqui as regras são argumentos do pedido — e a paleta é **imposta** com a
`color_image`, construída a partir do atlas do Kenney que já está no projeto.
É isso que impede uma peça nova de parecer colada por cima.
"""

from __future__ import annotations

import argparse
import base64
import io
import json
import os
import sys
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path

import shutil
import subprocess
import tempfile

RAIZ = Path(__file__).resolve().parent.parent
PALETA_PNG = RAIZ / "art" / "palette" / "kit.png"
PALETA_GPL = RAIZ / "art" / "palette" / "kit.gpl"
FONTES = RAIZ / "art" / "personagem"
DESTINO = RAIZ / "client" / "public" / "assets" / "chars"
NORMALIZA = RAIZ / "scripts" / "aseprite" / "normalize.lua"
API = "https://api.pixellab.ai/v2/create-image-pixflux"

ASEPRITE_CANDIDATOS = (
    r"C:\Program Files\Aseprite\Aseprite.exe",
    r"C:\Program Files (x86)\Aseprite\Aseprite.exe",
    r"C:\Program Files (x86)\Steam\steamapps\common\Aseprite\Aseprite.exe",
)

# A câmara do lobby olha de **42°**, não de 65 — mudou quando fui ler o código
# da referência em vez de o adivinhar das capturas de ecrã. «side» é a opção da
# PixelLab mais próxima de uma vista de três quartos baixa; «high top-down»
# devolvia figuras vistas de cima, que num mundo a 42° parecem esmagadas.
VISTA = "side"


@dataclass(frozen=True)
class Peca:
    nome: str
    descricao: str
    largura: int
    altura: int
    # Fixa, para a mesma peça sair igual entre corridas. Mudar a semente é a
    # forma de pedir outra tentativa sem mudar a descrição.
    semente: int
    isometrica: bool = False
    # Reduzido no Aseprite depois de gerado. A API tem um mínimo de 1024 px de
    # área, por isso uma peça pequena é pedida ao dobro e reduzida por dois.
    escala: float = 1.0


# 16 px = 1 unidade do mundo, como a folha de especificação manda. Uma
# personagem a 32x48 teria o dobro da densidade do chão, e pixels de tamanhos
# diferentes na mesma imagem são o sintoma mais visível de peças coladas.
# Uma pessoa mede uma unidade e meia: 16x24.
PECAS: tuple[Peca, ...] = (
    Peca(
        "avatar-base",
        "a single man standing facing the viewer, dark curly hair, short dark "
        "beard, olive skin, wearing a dark navy three-piece suit with a white "
        "shirt, full body, standing still, centered, dark outline, no background",
        64,
        64,
        semente=7001,
        escala=0.5,
    ),
    Peca(
        "avatar-cabelo",
        "only a head of short dark curly hair, no face, no body, floating, "
        "centered, dark outline, no background",
        64,
        64,
        semente=7002,
        escala=0.5,
    ),
    Peca(
        "avatar-barba",
        "only a short dark trimmed beard, no face, no body, floating, "
        "centered, dark outline, no background",
        64,
        64,
        semente=7003,
        escala=0.5,
    ),
    Peca(
        "avatar-fato",
        "only a dark navy three-piece suit jacket and trousers, no person "
        "inside, empty clothing, centered, dark outline, no background",
        64,
        64,
        semente=7004,
        escala=0.5,
    ),
)

def chave() -> str:
    """Lê a chave do ambiente ou do `.env`, sem nunca a mostrar."""
    valor = os.environ.get("PIXELLAB_API_KEY")
    if valor:
        return valor.strip()

    env = RAIZ / ".env"
    if env.exists():
        for linha in env.read_text(encoding="utf-8").splitlines():
            if linha.startswith("PIXELLAB_API_KEY="):
                return linha.split("=", 1)[1].strip()

    sys.exit("PIXELLAB_API_KEY não está definida (nem no ambiente nem no .env)")


def aseprite() -> str:
    """Onde está o Aseprite. É ele que faz o trabalho determinístico."""
    encontrado = shutil.which("aseprite")
    if encontrado:
        return encontrado
    for caminho in ASEPRITE_CANDIDATOS:
        if Path(caminho).exists():
            return caminho
    sys.exit(
        "Aseprite não encontrado. Põe-no no PATH ou instala-o no sítio habitual."
    )


def paleta_base64() -> str:
    """A paleta do projeto, como a API a quer em `color_image`.

    Vem do ficheiro que `scripts/aseprite/export-palette.lua` extrai do atlas —
    nao de uma lista escrita aqui. Uma lista a mao fica desactualizada em
    silencio no dia em que o atlas mudar, e o desencontro de paleta e o defeito
    mais visivel que ha num conjunto de pecas.
    """
    if not PALETA_PNG.exists():
        sys.exit(
            f"paleta nao encontrada em {PALETA_PNG}. "
            "Corre primeiro o export-palette.lua no Aseprite."
        )
    return base64.b64encode(PALETA_PNG.read_bytes()).decode("ascii")


def pedir(peca: Peca, paleta_b64: str, token: str) -> tuple[bytes, float]:
    corpo = {
        "description": peca.descricao,
        "image_size": {"width": peca.largura, "height": peca.altura},
        "view": VISTA,
        "direction": "south",
        "isometric": peca.isometrica,
        # A folha de especificação proíbe sombra pintada e fundo: as sombras do
        # lobby são reais e projectadas pela luz.
        "no_background": True,
        "outline": "single color black outline",
        "shading": "basic shading",
        "detail": "low detail",
        "color_image": {"type": "base64", "base64": paleta_b64, "format": "png"},
        "seed": peca.semente,
    }

    pedido = urllib.request.Request(
        API,
        data=json.dumps(corpo).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "User-Agent": "magrathea-asset-pipeline",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(pedido, timeout=180) as resposta:
            dados = json.loads(resposta.read().decode("utf-8"))
    except urllib.error.HTTPError as erro:
        detalhe = erro.read().decode("utf-8", "replace")[:400]
        sys.exit(f"{peca.nome}: a API respondeu {erro.code} — {detalhe}")

    custo = float((dados.get("usage") or {}).get("usd") or 0)
    return base64.b64decode(dados["image"]["base64"]), custo


def normalizar(bruto: bytes, nome: str, escala: float) -> Path:
    """Entrega a peça ao Aseprite, que aplica as regras de aceitação.

    Há uma só definição de «normalizado», e é a do `normalize.lua`: indexar
    contra a paleta do projeto, cortar os meios-tons que o `alphaTest` do lobby
    transformaria numa franja, aparar a margem, e guardar as duas formas — o
    `.aseprite` para se abrir e corrigir à mão, o `.png` para o jogo.

    Duas implementações da mesma regra divergiam na primeira correcção feita só
    num dos lados.
    """
    FONTES.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as pasta:
        cru = Path(pasta) / f"{nome}-bruto.png"
        cru.write_bytes(bruto)

        resultado = subprocess.run(
            [
                aseprite(),
                "-b",
                "--script-param", f"src={cru}",
                "--script-param", f"dst={FONTES / nome}",
                "--script-param", f"paleta={PALETA_GPL}",
                "--script-param", f"escala={escala}",
                "--script", str(NORMALIZA),
            ],
            capture_output=True,
            text=True,
            check=False,
        )

    if resultado.returncode != 0:
        sys.exit(f"{nome}: o Aseprite falhou — {resultado.stderr.strip()[:300]}")

    saida = resultado.stdout.strip()
    if saida:
        print("  " + saida.splitlines()[-1])

    fonte = FONTES / f"{nome}.png"
    if not fonte.exists():
        sys.exit(f"{nome}: o Aseprite não escreveu {fonte}")

    DESTINO.mkdir(parents=True, exist_ok=True)
    final = DESTINO / f"{nome}.png"
    shutil.copyfile(fonte, final)
    return final


def principal() -> None:
    argumentos = argparse.ArgumentParser(description=__doc__)
    argumentos.add_argument("nomes", nargs="*", help="peças a gerar")
    argumentos.add_argument("--todas", action="store_true")
    argumentos.add_argument("--listar", action="store_true")
    argumentos.add_argument(
        "--forcar",
        action="store_true",
        help="regerar peças que já existem (cada pedido custa dinheiro)",
    )
    opcoes = argumentos.parse_args()

    if opcoes.listar:
        for peca in PECAS:
            existe = (DESTINO / f"{peca.nome}.png").exists()
            alvo = f"{int(peca.largura * peca.escala)}x{int(peca.altura * peca.escala)}"
            print(f"{'[feita]' if existe else '[      ]'} {peca.nome:14s} "
                  f"pedido {peca.largura}x{peca.altura} -> {alvo}")
        return

    escolhidas = (
        PECAS
        if opcoes.todas
        else tuple(p for p in PECAS if p.nome in opcoes.nomes)
    )
    if not escolhidas:
        sys.exit("nada a fazer: dá nomes de peças, --todas, ou --listar")

    token = chave()
    paleta = paleta_base64()
    print(f"paleta: {PALETA_PNG.relative_to(RAIZ)}")
    total = 0.0

    for peca in escolhidas:
        destino = DESTINO / f"{peca.nome}.png"
        if destino.exists() and not opcoes.forcar:
            print(f"- {peca.nome}: ja existe (usa --forcar para regerar)")
            continue

        print(f"- {peca.nome}: a pedir {peca.largura}x{peca.altura}...")
        bruto, custo = pedir(peca, paleta, token)
        final = normalizar(bruto, peca.nome, peca.escala)
        total += custo
        print(f"  {final.relative_to(RAIZ)} — ${custo:.4f}")

    if total:
        print(f"custo desta corrida: ${total:.4f}")


if __name__ == "__main__":
    principal()
