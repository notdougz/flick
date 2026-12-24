# Flick

**No ar em https://flick.techdoug.com**

Uma rede neural aprende a lançar frisbee, ao vivo, no seu navegador. A primeira leva de 200 discos se perde quase toda, e em uns quinze segundos ela já acerta 195 de 200 pessoas que nunca viu. Depois entra alguém marcando na frente, e ela aprende a dar a volta. No fim você joga contra a rede que acabou de treinar, com o mouse, com o dedo ou com a mão na câmera.

Não há servidor. O treino, a física e a leitura da mão rodam no seu aparelho, e a imagem da câmera não sai dele.

## Rodar

Precisa de Node 22.18 ou mais novo.

```sh
npm ci
npm run pagina   # abre em http://localhost:4200
npm test         # física, rede, treino, filme, gesto, jogo e textos
npm run tipos    # confere os tipos
npm run build    # gera a página estática em dist/
```

`npm run teste-pagina` abre a página pronta em um navegador de verdade e joga nela. Precisa do Playwright, que não é dependência do projeto: `npm install --no-save playwright`.

O leitor de mão do MediaPipe não fica no repositório. `scripts/mao.ts` baixa o modelo oficial, confere a soma sha256 e coloca tudo em `public/mao/`. Isso acontece sozinho antes de `pagina` e de `build`.

## Como funciona

- **O voo** (`src/disco.ts`) usa os coeficientes de um disco medido em túnel de vento. O disco gira tão rápido que dá para tratar a rotação como a de um pião, e assim 200 deles cabem em um quadro.
- **A rede** (`src/rede.ts`) tem 272 pesos. Ela vê a distância, a direção e a altura de quem recebe, o vento e o marcador, e decide a mão, a força, a direção, a subida, a inclinação, o nariz e o giro do lançamento.
- **O treino** (`src/treino.ts`) mexe em uma rede só, do começo ao fim. Em cada leva ela diz como lançaria para dez pessoas, e para cada uma saem vinte variações desse lançamento, em pares opostos. As seis melhores de cada vinte puxam a rede para o jeito delas: a retropropagação calcula quanto cada peso teve a ver com isso, e o Adam escolhe o tamanho do passo. Não há exemplo humano, e ninguém explica a ela como um disco voa.
- **O roteiro** (`src/licoes.ts`) é de 1.500 levas: 300 em campo livre e 1.200 com marcador. O filme da abertura mostra algumas e termina em uns 55 segundos. A linha do tempo guarda 39 paradas, para ver com calma.
- **O jogo** (`pagina/jogo.ts`) usa os pesos treinados na tela, em três momentos da lição com marcador: 15, 70 e 1.200 levas. Quem joga antes de o treino chegar lá começa do mesmo jeito, e a rede só atrasa a vez dela.
- **O gesto** (`src/gesto.ts` e `pagina/regra.ts`) vira força, direção, inclinação e curva. O arco que você desenha na tela é o arco que o disco faz.
- **A página** (`pagina/`) desenha a cena em three.js. Sem placa de vídeo, ou depois de vários segundos abaixo de 15 quadros por segundo, ela passa para a mesma cena em desenho 2D (`pagina/plano.ts`). Um aparelho que levaria mais de dois minutos para treinar usa as redes do mesmo treino, já feitas, de `dados/redes.json`, e a página avisa.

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
2. **Uma saída para as duas mãos.** Flick e backhand dividiam a mesma saída da rede, e o que servia para um atrapalhava o outro. Depois de 600 levas com marcador, 13% dos discos ainda batiam nele. Com uma saída para cada mão, 3% (seis sementes).

### As adversárias

`npm run partidas`. Mil partidas simuladas contra um iniciante de mentira, com a mão tremendo e a mira torta (`avaliacao/novato.ts`). Cada célula é pessoa ganha / empate / rede ganha.

| Rede depois de | iniciante que desenha o arco | que só desenha metade das vezes |
|---|---|---|
| 15 levas com marcador | 42% / 27% / 31% | 29% / 26% / 46% |
| 70 levas | 13% / 25% / 62% | 7% / 16% / 77% |
| 1.200 levas | 0% / 8% / 92% | 0% / 3% / 97% |

O iniciante é um modelo, não gente. Ninguém mediu ainda como uma pessoa que nunca jogou se sai.

## Gravar

Com `?filme=1` o relógio só anda quando você manda, e a mesma semente dá sempre o mesmo filme. Junte `&plano` para o desenho em 2D, que não precisa de placa de vídeo.

```js
await page.goto("http://localhost:4200/?filme=1");
await page.evaluate(() => avancar(1000 / 60)); // um quadro
```

- `flick.ir(i, segundo)` vai para uma parada da linha do tempo. `flick.onde("marcada", 110)` diz qual é o `i` daquela leva, e sem o número é a prova que fecha a lição.
- `await flick.jogar(semente)` abre o jogo, e `flick.rodada(n)` pula para o disco `n`, de 1 a 5. Os dois últimos têm marcador.
- `flick.lancar()` faz um gesto de gente que chega em quem recebe. Para um gesto seu, `flick.gesto(pontos)`.

Um corte de 25 segundos que conta tudo, com os segundos de cada parte:

```js
flick.ir(flick.onde("livre", 1));      // 3 s: a primeira leva se perde
flick.ir(flick.onde("livre", 12));     // 2,5 s: os discos já procuram as pessoas
flick.ir(flick.onde("livre", 30));     // 2,5 s
flick.ir(flick.onde("livre"));         // 5 s: a prova, com o resultado aos 3 s
flick.ir(flick.onde("marcada", 1));    // 3 s: entra o marcador, e ela bate nele
flick.ir(flick.onde("marcada", 110));  // 3,5 s: o contorno
await flick.jogar(11);
flick.rodada(4);                       // 1,5 s: o exemplo do gesto
flick.lancar();                        // 4 s: a pessoa lança por fora, e pegam
```

## Créditos

Feito por [Douglas Oliveira](https://techdoug.com) com o Claude Code. O modelo do voo vem da [tese da Sarah Hummel](https://morleyfielddgc.files.wordpress.com/2009/04/hummelthesis.pdf). As licenças de fontes, bibliotecas e modelo estão em `public/licencas.txt`, e o código sai pela licença MIT.
