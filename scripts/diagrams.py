"""Desenha os diagramas da documentação, em PNG.

    python -I scripts/diagrams.py

Porque é que isto é um script e não um ficheiro de desenho: um diagrama feito à
mão numa ferramenta fica desactualizado em silêncio no dia em que a arquitetura
muda, e ninguém sabe dizer qual das duas versões é a verdadeira. Aqui o desenho
é código, vive ao lado do que descreve, e corrigi-lo é uma linha — a mesma
razão por que a paleta da arte é extraída do atlas em vez de escrita à mão.

Sem dependências novas: só PIL, que já cá estava. As fontes são as do sistema,
com recurso à de omissão se faltarem.
"""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

RAIZ = Path(__file__).resolve().parent.parent
DESTINO = RAIZ / "docs" / "atlas" / "diagrams"

# Desenha-se ao dobro e reduz-se: dá arestas suaves sem depender de
# antialiasing de texto, que varia com a fonte e o sistema.
ESCALA = 2

PAPEL = (247, 243, 234)
TINTA = (58, 46, 34)
TINTA_FRACA = (122, 106, 84)
MOLDURA = (176, 158, 128)

# As cores dizem o que é provado e o que não é — é a distinção que este projeto
# faz em todo o lado, e um diagrama que a esconda mente por omissão.
PROVADO = (210, 228, 206)
PROVADO_BORDA = (104, 150, 96)
POR_PROVAR = (246, 220, 206)
POR_PROVAR_BORDA = (186, 106, 76)
NEUTRO = (232, 226, 212)
NEUTRO_BORDA = (176, 158, 128)

FONTES = [
    r"C:\Windows\Fonts\consola.ttf",
    r"C:\Windows\Fonts\segoeui.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
]


def fonte(tamanho: int) -> ImageFont.ImageFont:
    for caminho in FONTES:
        if Path(caminho).exists():
            return ImageFont.truetype(caminho, tamanho * ESCALA)
    return ImageFont.load_default()


class Tela:
    def __init__(self, largura: int, altura: int, titulo: str, legenda: str = ""):
        self.w = largura
        self.h = altura
        self.img = Image.new("RGB", (largura * ESCALA, altura * ESCALA), PAPEL)
        self.d = ImageDraw.Draw(self.img)
        self.titulo(titulo, legenda)

    def _e(self, v: float) -> int:
        return int(v * ESCALA)

    def titulo(self, texto: str, legenda: str) -> None:
        self.d.text((self._e(24), self._e(20)), texto, font=fonte(15), fill=TINTA)
        if legenda:
            self.d.text(
                (self._e(24), self._e(42)), legenda, font=fonte(9), fill=TINTA_FRACA
            )

    def caixa(
        self,
        x: float,
        y: float,
        w: float,
        h: float,
        titulo: str,
        linhas: list[str] | None = None,
        cor: tuple = NEUTRO,
        borda: tuple = NEUTRO_BORDA,
    ) -> None:
        self.d.rectangle(
            [self._e(x), self._e(y), self._e(x + w), self._e(y + h)],
            fill=cor,
            outline=borda,
            width=self._e(1.5),
        )
        self.d.text(
            (self._e(x + 10), self._e(y + 8)), titulo, font=fonte(11), fill=TINTA
        )
        for i, linha in enumerate(linhas or []):
            self.d.text(
                (self._e(x + 10), self._e(y + 26 + i * 14)),
                linha,
                font=fonte(8),
                fill=TINTA_FRACA,
            )

    def seta(
        self, x1: float, y1: float, x2: float, y2: float, rotulo: str = ""
    ) -> None:
        self.d.line(
            [self._e(x1), self._e(y1), self._e(x2), self._e(y2)],
            fill=TINTA_FRACA,
            width=self._e(1.5),
        )
        # A ponta, desenhada à mão: três pontos bastam e não trazem dependência.
        import math

        ang = math.atan2(y2 - y1, x2 - x1)
        for sinal in (-1, 1):
            a = ang + sinal * 2.6
            self.d.line(
                [
                    self._e(x2),
                    self._e(y2),
                    self._e(x2 + 8 * math.cos(a)),
                    self._e(y2 + 8 * math.sin(a)),
                ],
                fill=TINTA_FRACA,
                width=self._e(1.5),
            )
        if rotulo:
            self.d.text(
                (self._e((x1 + x2) / 2 + 6), self._e((y1 + y2) / 2 - 14)),
                rotulo,
                font=fonte(8),
                fill=TINTA_FRACA,
            )

    def nota(self, x: float, y: float, texto: str) -> None:
        self.d.text((self._e(x), self._e(y)), texto, font=fonte(8), fill=TINTA_FRACA)

    def legenda_cores(self, x: float, y: float) -> None:
        itens = [
            (PROVADO, PROVADO_BORDA, "provado por testes"),
            (POR_PROVAR, POR_PROVAR_BORDA, "escrito, nunca exercido"),
        ]
        for i, (cor, borda, texto) in enumerate(itens):
            cy = y + i * 18
            self.d.rectangle(
                [self._e(x), self._e(cy), self._e(x + 12), self._e(cy + 10)],
                fill=cor,
                outline=borda,
                width=self._e(1),
            )
            self.d.text(
                (self._e(x + 18), self._e(cy)), texto, font=fonte(8), fill=TINTA_FRACA
            )

    def gravar(self, nome: str) -> Path:
        DESTINO.mkdir(parents=True, exist_ok=True)
        destino = DESTINO / nome
        self.img.resize((self.w, self.h), Image.LANCZOS).save(destino)
        return destino


def arquitetura() -> Path:
    t = Tela(
        900,
        590,
        "Magrathea — arquitetura",
        "Um monólito modular. Um processo, uma base de dados, fronteiras explícitas.",
    )

    t.caixa(
        24, 70, 400, 150,
        "cliente — o lobby é a aplicação",
        [
            "three.js imperativo, sem router: não há páginas",
            "banco · cartório · mercado · torre",
            "engine/ (movimento, colisão, câmara) — testado",
        ],
        PROVADO, PROVADO_BORDA,
    )

    t.caixa(
        476, 70, 400, 150,
        "shared/ — motores puros",
        [
            "finance/   66 meses, cenários, superfície",
            "graph/     composição de caminhos",
            "memory/    divisão e recuperação",
            "intelligence/  verifica que o modelo não inventou",
        ],
        PROVADO, PROVADO_BORDA,
    )

    t.caixa(
        24, 260, 852, 130,
        "api/ — Express 5, OpenAPI 3.1, sessões Bearer opacas",
        [
            "auth · events · entities · plan · memory · recall · intelligence",
            "rota → middleware → controlador → serviço → repositório",
            "nenhum destes sete foi alguma vez exercido contra um Postgres",
        ],
        POR_PROVAR, POR_PROVAR_BORDA,
    )

    t.caixa(
        24, 430, 400, 90,
        "PostgreSQL + pgvector",
        ["uma base de dados, não cinco", "o grafo vive em tabelas, não num Neo4j"],
        NEUTRO, NEUTRO_BORDA,
    )

    t.caixa(
        476, 430, 400, 90,
        "LanguageModel (ADR-007)",
        ["duas operações: complete, embed", "adaptador Ollama; nenhum SDK em domínio"],
        NEUTRO, NEUTRO_BORDA,
    )

    t.seta(224, 220, 224, 260)
    t.seta(676, 220, 676, 260)
    t.seta(224, 390, 224, 430)
    t.seta(676, 390, 676, 430)

    t.legenda_cores(24, 540)
    return t.gravar("arquitetura.png")


def ciclo() -> Path:
    t = Tela(
        900,
        380,
        "A camada cognitiva",
        "O LLM aparece nas pontas. O meio é determinístico e testado (ADR-006).",
    )

    passos = [
        ("interpretar", "LLM\no que é que isto quer?", NEUTRO, NEUTRO_BORDA),
        ("recuperar", "vetores + grafo\n+ registos", PROVADO, PROVADO_BORDA),
        ("calcular", "motor puro\no número", PROVADO, PROVADO_BORDA),
        ("explicar", "LLM\no que o número diz", NEUTRO, NEUTRO_BORDA),
    ]

    x = 24
    for i, (nome, sub, cor, borda) in enumerate(passos):
        t.caixa(x, 90, 190, 100, nome, sub.split("\n"), cor, borda)
        if i < 3:
            t.seta(x + 190, 140, x + 214, 140)
        x += 214

    t.nota(
        24,
        220,
        "O que está ligado: embed (memória) e complete (explicar).",
    )
    t.nota(
        24,
        240,
        "O que falta: interpretar uma pergunta, e o ciclo inteiro num pedido só.",
    )
    t.nota(
        24,
        276,
        "A regra, verificada e não pedida: todo o número da resposta tem de ser",
    )
    t.nota(
        24,
        294,
        "um dos números dados. Arredondar conta como inventar — «cerca de 1.800 €»",
    )
    t.nota(24, 312, "sobre um facto de 1.843 € é um número que não existe no plano.")

    t.legenda_cores(680, 230)
    return t.gravar("ciclo-cognitivo.png")


def lugares() -> Path:
    t = Tela(
        900,
        470,
        "Os lugares, e o que cada um abre",
        "Não há páginas. Cada domínio é um sítio; E à porta abre o que lá se faz.",
    )

    t.caixa(
        300, 80, 300, 110,
        "o banco  (norte da praça)",
        [
            "o conselho — decisões e alavancas",
            "o livro-razão — 66 meses, anos, linha do tempo",
            "os caminhos — 18 finais, com o custo de cada",
            "aluguel vs empréstimo — a linha de equilíbrio",
        ],
        PROVADO, PROVADO_BORDA,
    )

    t.caixa(
        24, 230, 250, 90,
        "o cartório  (noroeste)",
        ["a compra", "alugar vs comprar", "o empréstimo", "os mestrados"],
        PROVADO, PROVADO_BORDA,
    )

    t.caixa(
        325, 230, 250, 90,
        "o mercado  (oeste)",
        ["lançar um gasto num mês", "e ver o efeito no plano inteiro"],
        PROVADO, PROVADO_BORDA,
    )

    t.caixa(
        626, 230, 250, 90,
        "a torre  (nascente)",
        ["a lista de livros", "a memória, quando o gate correr"],
        POR_PROVAR, POR_PROVAR_BORDA,
    )

    t.nota(24, 352, "Sem sítio ainda: o grafo. É o único domínio que não tem lugar.")
    t.nota(
        24,
        372,
        "As onze páginas antigas foram apagadas depois de os números de cada painel",
    )
    t.nota(24, 390, "terem sido conferidos contra a página que ele substituía.")

    t.legenda_cores(626, 356)
    return t.gravar("lugares.png")


def principal() -> None:
    for desenha in (arquitetura, ciclo, lugares):
        destino = desenha()
        print(f"  {destino.relative_to(RAIZ)}")


if __name__ == "__main__":
    principal()
