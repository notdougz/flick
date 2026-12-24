# Flick

**Uma IA aprende a lançar frisbee na sua frente. Depois é a sua vez.**

No ar em https://flick.techdoug.com

![Quatro lançamentos: a tentativa 1 cai longe, a 1.000 e a 3.000 ainda erram, e a 6.000 faz a curva e chega na mão](docs/historia.jpg)

A IA treina de verdade, no navegador de quem abre a página. A primeira tela mostra quatro lançamentos dela para a mesma pessoa: a tentativa 1, a 1.000, a 3.000 e a 6.000. As três primeiras passam a 8,0 m, 5,6 m e 1,9 m de quem espera, e a última chega na mão. O voo é o que a rede daria naquele ponto do treino, sem retoque; o lugar de quem recebe foi escolhido porque conta bem essa história, e `testes/historia.test.ts` confere os números.

Depois vem um passo a passo de três lançamentos e uma partida de cinco discos contra a IA, com o mouse, o dedo ou o teclado. A segunda página, [Como foi feito](https://flick.techdoug.com/por-dentro/), mostra o treino inteiro e o que foi medido.

Não há servidor. O treino e a física rodam no aparelho de quem visita.

## Rodar

Precisa de Node 22.18 ou mais novo.

```sh
npm ci
npm run pagina   # abre em http://localhost:4200
npm test         # física, rede, treino, história, gesto, jogo e textos
npm run tipos    # confere os tipos
npm run build    # gera a página estática em dist/
```

`npm run teste-pagina` abre a página pronta em um navegador de verdade e joga nela. Precisa do Playwright, que não é dependência do projeto: `npm install --no-save playwright`.

O leitor de mão do MediaPipe não fica no repositório. `scripts/mao.ts` baixa o modelo oficial, confere a soma sha256 e coloca tudo em `public/mao/`. Isso acontece sozinho antes de `pagina` e de `build`.

## Como funciona

- **O voo** (`src/disco.ts`) usa os coeficientes de um disco medido em túnel de vento. O disco gira tão rápido que dá para tratar a rotação como a de um pião, e assim 200 deles cabem em um quadro.
- **A rede** (`src/rede.ts`) tem 272 pesos. Ela vê a distância, a direção e a altura de quem recebe, o vento e o marcador, e decide a mão, a força, a direção, a subida, a inclinação, o nariz e o giro do lançamento.
- **O treino** (`src/treino.ts`) mexe em uma rede só, do começo ao fim. Em cada leva ela diz como lançaria para dez pessoas, e para cada uma saem vinte variações desse lançamento, em pares opostos. As seis melhores de cada vinte puxam a rede para o jeito delas: a retropropagação calcula quanto cada peso teve a ver com isso, e o Adam escolhe o tamanho do passo. Não há exemplo humano, e ninguém explica a ela como um disco voa.
- **O roteiro** (`src/licoes.ts`) é de 1.500 levas: 300 em campo livre e 1.200 com marcador. A história da abertura usa a rede crua e a das levas 5, 15 e 30, e cada leva são 200 lançamentos. Na leva 30, 95 de 200 discos já chegam, e na prova que fecha a primeira lição são 195 de 200, em lugares que ela nunca viu. O filme da segunda página mostra as duas lições em uns 55 segundos, e a linha do tempo guarda 39 paradas.
- **O jogo** (`pagina/jogo.ts`) tem o passo a passo e a partida. A adversária é a rede treinada na tela, em três momentos da lição com marcador: 15, 70 e 1.200 levas. Quem ganha sobe para a próxima. Quem joga antes de o treino chegar lá começa do mesmo jeito, e a rede só atrasa a vez dela.
- **O gesto** (`src/gesto.ts` e `pagina/regra.ts`) vira força, direção, inclinação e curva. O arco que você desenha na tela é o arco que o disco faz. A mira tem ajuda (`ajudar`): a página procura, em volta do seu lançamento, o mais parecido que chega. No passo a passo ela procura longe, e na partida só 6% dessa folga.
- **A mão na câmera** (`src/mao.ts` e `pagina/camera.ts`) é um experimento, em `/?camera`, com entrada só pela segunda página. O MediaPipe acha a mão, no próprio aparelho. Fechar a mão pega o disco, e ele sai quando ela abre, quando freia ou quando some da imagem no meio do embalo.
- **A página** (`pagina/`) desenha a cena em three.js. Sem placa de vídeo, ou depois de vários segundos abaixo de 15 quadros por segundo, ela passa para a mesma cena em desenho 2D (`pagina/plano.ts`). Um aparelho que levaria mais de dois minutos para treinar usa as redes do mesmo treino, já feitas, de `dados/redes.json`, e a segunda página avisa.

A mesma semente dá o mesmo treino em qualquer navegador. Funções como `Math.exp` mudam no último bit de um motor para outro, então o que se acumula é cortado em 17 bits a cada leva.

## Números

Tudo aqui sai de um comando, e `testes/textos.test.ts` confere se a página e este arquivo dizem o que está em `dados/`.

### Três jeitos de aprender

`npm run metodos`. Discos ao alcance (até 1,5 m) em mil alvos nunca vistos, em campo livre, com 200 discos por leva e média de três sementes.

| | leva 30 | leva 100 | leva 300 |
|---|---|---|---|
| Evolução clássica: 50 redes, as melhores têm filhos | 1,7% | 4,4% | 14,5% |
| Mexer nos pesos, aos pares | 27,9% | 85,5% | 92,9% |
| Mexer no lançamento, o escolhido | 62,8% | 86,7% | 97,7% |

A vantagem do escolhido está no começo. Na leva 100 ele e o segundo quase empatam. Como a graça da página é ver a virada nos primeiros segundos, o começo decidiu.

### Mil alvos nunca vistos

`npm run numeros`. A rede da página termina com 97,6% em campo livre e 90,0% com alguém marcando. Em campo livre, ela passa de quem só sabe lançar reto (55,6%) entre as levas 26 e 30.

A semente da página é boa, e foi escolhida por isso. Outras dez sementes terminam em média com 96,2% em campo livre (de 93,8% a 97,9%) e 79,8% com marcador (de 46,3% a 90,8%).

### A física conferida

`testes/disco.test.ts` compara o voo rápido com a rotação completa da tese, gerada por `referencia/gerar.py`. No pior ponto de todos os voos, os dois discos ficam a 3,4 cm um do outro. A página refaz essa conta no navegador de quem visita.

### Os dois furos

`npm run furos` treina de novo sem cada conserto e compara, nas mesmas sementes.

1. **O míssil.** A nota só olhava se o disco passava perto, e lançar no limite do braço errava menos. O disco saía a 22,7 m/s e chegava a 13,5, difícil de pegar. Com a velocidade de chegada na nota, chega a 11,2 (três sementes, 1.200 levas livres).
2. **Uma saída para as duas mãos.** Forehand e backhand dividiam a mesma saída da rede, e o que servia para um atrapalhava o outro. Depois de 600 levas com marcador, 13% dos discos ainda batiam nele. Com uma saída para cada mão, 3% (seis sementes).

### As adversárias

`npm run partidas`. Mil partidas simuladas contra um iniciante de mentira, com a mão tremendo, a mira torta e a mesma ajuda da página (`avaliacao/novato.ts`). Cada célula é pessoa ganha / empate / rede ganha.

| Rede depois de | iniciante que desenha o arco | que só desenha metade das vezes |
|---|---|---|
| 15 levas com marcador | 66% / 22% / 12% | 43% / 29% / 28% |
| 70 levas | 28% / 35% / 37% | 14% / 25% / 61% |
| 1.200 levas | 2% / 38% / 60% | 1% / 15% / 84% |

O iniciante é um modelo, não gente. Ninguém mediu ainda como uma pessoa que nunca jogou se sai.

### A mão na câmera

Fotos públicas de mão aberta e de mão fechada, movidas por um caminho em um vídeo e entregues ao Chromium como câmera falsa (`--use-file-for-fake-video-capture`). As três cenas têm mão perto, mão longe e gesto rápido, com borrão. Em três partidas inteiras, uma por cena, o disco foi pego 18 vezes, saiu nas 18 e chegou em 16. Isso prova que ele pega, puxa e solta, e não que é gostoso de jogar: nenhuma pessoa testou ainda, e por isso o botão não está na página principal. Na mira, a câmera tem a mesma folga do passo a passo durante a partida inteira.

## O esporte

- O nome do projeto é Flick, mas o lançamento se chama **forehand**. Ele sai pela direita de quem é destro, com o pé direito abrindo para o lado. O **backhand** sai pela esquerda, com o pé direito cruzando na frente do corpo. O pé esquerdo é o pivô e não sai do lugar.
- O campo segue as [regras da WFDF](https://rules.wfdf.sport/): 100 por 37 metros, com zonas de pontuação de 18. Quem recebe está sempre dentro da zona, então disco na mão é ponto.
- O marcador fica a 2,6 m, de braços abertos e baixos. A regra pede menos de três metros e pelo menos a distância de um disco. Em um teste à parte, com o marcador a 1,5 m, o mesmo treino chegou a 78% em vez de 90%.
- A contagem de dez segundos do marcador não existe aqui.

## Gravar

Com `?filme=1` o relógio só anda quando você manda, e o filme sai sempre igual. Junte `&plano` para o desenho em 2D, que não precisa de placa de vídeo.

```js
// 26 segundos em 1080x1350: a janela tem 720x900 e a escala é 1,5
const page = await browser.newPage({ viewport: { width: 720, height: 900 }, deviceScaleFactor: 1.5 });
await page.goto("http://localhost:4200/?filme=1");
await page.waitForSelector("html[data-pronto]");
for (let q = 0; q < 26 * 30; q++) {
  await page.evaluate(() => avancar(1000 / 30));
  await page.screenshot({ path: `quadros/${String(q).padStart(4, "0")}.png` });
}
```

Só com `avancar`, o filme conta a história da abertura (12 s), aperta o botão e lança dois discos no lugar da pessoa: um reto e um em curva, por fora do marcador. Para dirigir por conta própria:

- `await flick.jogar()` abre o passo a passo, e `flick.jogar(false, semente)` vai direto para a partida.
- `flick.jogo.pular(n, true)` vai para o passo `n` (0 a 2), e `flick.jogo.pular(n)` para o disco `n` da partida (0 a 4). Os dois últimos têm marcador.
- `await flick.lancar()` faz um gesto de gente que chega em quem recebe. Para um gesto seu, `flick.gesto(pontos)`.

## Créditos

Feito por [Douglas Oliveira](https://techdoug.com) com o Claude Code. O modelo do voo vem da [tese da Sarah Hummel](https://morleyfielddgc.files.wordpress.com/2009/04/hummelthesis.pdf). As licenças de fontes, bibliotecas e modelo estão em `public/licencas.txt`, e o código sai pela licença MIT.
