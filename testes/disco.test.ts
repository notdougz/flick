import assert from "node:assert/strict";
import { test } from "node:test";
import { Discos, PASSO, type Lancamento } from "../src/disco.ts";
import referencia from "./referencia.json" with { type: "json" };

const GRAU = Math.PI / 180;
const base: Lancamento = { forca: 18, direcao: 0, subida: 6 * GRAU, inclinacao: 0, nariz: 4 * GRAU, giro: -72, x: 0, y: 0, z: 1 };

function voar(l: Partial<Lancamento>, vento: [number, number] = [0, 0]) {
  const s = new Discos(1);
  s.lancar(0, { ...base, ...l }, ...vento);
  const pontos: [number, number, number][] = [[s.x[0]!, s.y[0]!, s.z[0]!]];
  for (let t = 0; s.voando[0] && t < 12; t += PASSO) {
    s.passo();
    pontos.push([s.x[0]!, s.y[0]!, s.z[0]!]);
  }
  return { s, pontos, fim: pontos.at(-1)!, tempo: (pontos.length - 1) * PASSO, pico: Math.max(...pontos.map((p) => p[2])) };
}

test("fica a menos de 6 cm da rotação completa, o voo inteiro", () => {
  for (const v of referencia.voos) {
    const s = new Discos(1);
    [s.x[0], s.y[0], s.z[0]] = v.partida.p as [number, number, number];
    [s.vx[0], s.vy[0], s.vz[0]] = v.partida.v as [number, number, number];
    [s.nx[0], s.ny[0], s.nz[0]] = v.partida.n as [number, number, number];
    [s.ventoX[0], s.ventoY[0]] = v.ar as [number, number];
    s.giro[0] = v.partida.giro;
    s.voando[0] = 1;
    let k = 1;
    for (let t = PASSO; s.voando[0] && t < 12; t += PASSO) {
      const [x, y, z] = [s.x[0]!, s.y[0]!, s.z[0]!];
      s.passo();
      for (; k < v.pontos.length - 1 && v.pontos[k]![0]! <= t; k++) {
        const [tt, rx, ry, rz] = v.pontos[k] as [number, number, number, number];
        const f = (tt - t + PASSO) / PASSO;
        const erro = Math.hypot(x + f * (s.x[0]! - x) - rx, y + f * (s.y[0]! - y) - ry, z + f * (s.z[0]! - z) - rz);
        assert.ok(erro < 0.06, `${v.nome}: ${(erro * 100).toFixed(1)} cm em ${tt} s`);
      }
    }
    const [, fx, fy] = v.pontos.at(-1) as [number, number, number, number];
    assert.ok(Math.hypot(s.x[0]! - fx, s.y[0]! - fy) < 0.06, `${v.nome}: pouso`);
  }
});

test("a referência repete o voo publicado na tese, dentro de 6%", () => {
  const v = referencia.voos[0]!;
  const perto = (a: number, b: number) => assert.ok(Math.abs(a / b - 1) < 0.06, `${a} e ${b}`);
  perto(v.pontos.at(-1)![2]!, v.publicado!.distancia);
  perto(Math.max(...v.pontos.map((p) => p[3]!)), v.publicado!.pico);
  perto(v.tempo, v.publicado!.tempo);
});

test("o giro escolhe o lado da curva, e um é o espelho do outro", () => {
  const backhand = voar({ giro: -72 });
  const forehand = voar({ giro: 72 });
  assert.ok(backhand.fim[0] > 1, "backhand forte e chato foge para a direita");
  assert.ok(Math.abs(backhand.fim[0] + forehand.fim[0]) < 1e-9);
  assert.ok(Math.abs(backhand.fim[1] - forehand.fim[1]) < 1e-9);
});

test("no fim do voo, devagar, a inclinação volta para o outro lado", () => {
  const s = new Discos(1);
  s.lancar(0, { ...base, forca: 14, subida: 6 * GRAU, nariz: 5 * GRAU, giro: -50 });
  let maior = -1;
  while (s.passo()) maior = Math.max(maior, s.nx[0]!);
  assert.ok(maior > 0.02 && s.nx[0]! < maior - 0.05, `foi até ${maior.toFixed(3)} e terminou em ${s.nx[0]!.toFixed(3)}`);
});

test("baixar a borda de fora deixa o voo reto, como todo jogador aprende", () => {
  const chato = Math.abs(voar({}).fim[0]);
  const corrigido = Math.min(...[-3, -5, -7, -9].map((g) => Math.abs(voar({ inclinacao: g * GRAU }).fim[0])));
  assert.ok(corrigido < chato / 3, `${corrigido.toFixed(2)} contra ${chato.toFixed(2)}`);
});

test("inclinar curva: borda direita para baixo leva para a direita", () => {
  assert.ok(voar({ inclinacao: 12 * GRAU }).fim[0] > voar({}).fim[0] + 3);
  assert.ok(voar({ inclinacao: -12 * GRAU }).fim[0] < voar({}).fim[0] - 3);
});

test("nariz para cima sobe mais e vai menos longe", () => {
  const reto = voar({ nariz: 2 * GRAU });
  const flutua = voar({ nariz: 14 * GRAU });
  assert.ok(flutua.pico > reto.pico + 2);
  assert.ok(flutua.fim[1] < reto.fim[1]);
});

test("lançado quase em pé, estola e volta para quem lançou", () => {
  const { pontos } = voar({ forca: 16, subida: 38 * GRAU, nariz: 12 * GRAU, giro: -64 });
  const longe = Math.max(...pontos.map((p) => p[1]));
  assert.ok(pontos.at(-1)![1] < longe - 2, `foi a ${longe.toFixed(1)} m e caiu a ${pontos.at(-1)![1].toFixed(1)} m`);
});

test("vento contra segura e vento de lado leva", () => {
  assert.ok(voar({}, [0, -5]).fim[1] < voar({}).fim[1] - 3);
  assert.ok(voar({}, [4, 0]).fim[0] > voar({}).fim[0] + 2);
});

test("nunca ganha energia do nada, nem lançado torto", () => {
  const s = new Discos(1);
  for (const inclinacao of [-1.2, -0.4, 0, 0.8]) {
    for (const nariz of [-0.6, 0, 0.3, 0.9]) {
      s.lancar(0, { ...base, forca: 26, inclinacao, nariz, subida: 0.4 });
      const energia = () => 0.5 * (s.vx[0]! ** 2 + s.vy[0]! ** 2 + s.vz[0]! ** 2) + 9.7935 * s.z[0]!;
      let antes = energia();
      while (s.passo()) {
        const agora = energia();
        assert.ok(agora <= antes + 1e-6, "energia subiu");
        antes = agora;
      }
    }
  }
});
