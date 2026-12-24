# Flick

Duzentos discos de frisbee aprendem a voar no seu navegador. Eles começam errando feio, e a cada leva os melhores viram a próxima. Depois um marcador entra na frente, e eles aprendem a contornar. No fim, você joga contra a rede que acabou de treinar, com o mouse, com o dedo ou com a mão na câmera.

Não há servidor. O treino, a física e a leitura da mão rodam no seu aparelho, e a imagem da câmera não sai dele.

## Rodar

Precisa de Node 22.18 ou mais novo.

```sh
npm ci
npm run pagina   # abre em http://localhost:5173
npm test         # física, rede, treino, gesto e jogo
npm run tipos    # confere os tipos
npm run build    # gera a página estática em dist/
```

O leitor de mão do MediaPipe não fica no repositório. `scripts/mao.ts` baixa o modelo oficial, confere a soma sha256 e coloca tudo em `public/mao/`. Isso acontece sozinho antes de `pagina` e de `build`.

## Como funciona

- **O voo** (`src/disco.ts`) usa os coeficientes de um disco medido em túnel de vento. O disco gira tão rápido que dá para tratar a rotação como a de um pião, e assim 200 deles cabem em um quadro. `testes/` compara esse voo com a rotação completa, gerada por `referencia/gerar.py`: no pior ponto, os dois ficam a 3,4 cm um do outro.
- **A rede** (`src/rede.ts`) tem 272 números. Ela vê a distância, a direção e a altura de quem recebe, o vento e o marcador, e decide a mão, a força, a direção, a subida, a inclinação, o nariz e o giro do lançamento.
- **O treino** (`src/treino.ts`) sorteia 200 redes parecidas, lança todas, guarda as melhores e repete. Não há gradiente nem exemplo humano.
- **O gesto** (`src/gesto.ts` e `pagina/regra.ts`) vira força, direção, inclinação e curva. O arco que você desenha na tela é o arco que o disco faz.
- **A página** (`pagina/`) desenha tudo em three.js. Em aparelho lento ou sem WebGL, ela troca para o campo visto de cima e usa redes já treinadas, de `dados/redes.json`.

## Números

`npm run numeros` e `npm run metodos` refazem as contas que a página mostra, em mil alvos que o treino nunca viu. O treino de demonstração usa sempre a mesma semente, mas outras sementes aprendem em ritmos diferentes: por isso a página fala da média.

## Gravar

Com `?filme=1` o relógio só anda quando você manda, e a mesma semente dá sempre o mesmo filme.

```js
await page.goto("http://localhost:5173/?filme=1");
await page.evaluate(() => avancar(1000 / 60)); // um quadro
```

`flick.ir(leva)` vai para uma leva, `flick.jogar(semente)` abre o jogo e `flick.gesto(pontos)` lança.

## Créditos

Feito por [Douglas Oliveira](https://techdoug.com) com o Claude Code. O modelo do voo vem da [tese da Sarah Hummel](https://morleyfielddgc.files.wordpress.com/2009/04/hummelthesis.pdf). As licenças de fontes, bibliotecas e modelo estão em `public/licencas.txt`, e o código sai pela licença MIT.
