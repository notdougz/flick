"""Voos de referência para conferir o motor em TypeScript.

Integra a rotação completa do disco (com o bamboleio), pelas equações da tese de Sarah Hummel
(UC Davis, 2003, "Frisbee Throw Biomechanics", apêndice com discfltEOM.m), com um integrador de
passo variável do scipy. É lento e preciso. O motor da página usa uma versão mais simples, e
testes/disco.test.ts mede quanto os dois se afastam.

    pip install scipy
    python3 referencia/gerar.py > testes/referencia.json
"""

import json
import sys

import numpy as np
from scipy.integrate import solve_ivp
from scipy.interpolate import RectBivariateSpline

M, G, AREA, RHO = 0.175, 9.7935, 0.057, 1.23
I_GIRO, I_PLANO = 0.002352, 0.001219
D = 2 * np.sqrt(AREA / np.pi)
CMQ, CRP, CNR = -1.44e-2, -1.25e-2, -3.41e-5

GRAUS = np.pi / 180


def placa(grau):
    """0 enquanto vale a medida do túnel de vento, 1 quando o disco já é uma placa de lado no vento."""
    x = np.clip((grau - 34) / 18 if grau >= 0 else (-grau - 14) / 18, 0, 1)
    return x * x * (3 - 2 * x)


def tabela(graus, valores, de_frente):
    """Reta entre dois pontos medidos. Com uma curva suave no lugar da reta, o pouso muda até 1 m."""
    def ler(alfa):
        g = alfa / GRAUS
        i = int(np.clip(np.searchsorted(graus, g) - 1, 0, len(graus) - 2))
        medido = valores[i] + (valores[i + 1] - valores[i]) * (g - graus[i]) / (graus[i + 1] - graus[i])
        return (1 - placa(g)) * medido + placa(g) * de_frente(alfa)
    return ler


# Potts e Crowther (2002), túnel de vento, como a tese transcreve
CL = tabela([-10, -3, 0, 5, 10, 15, 20, 25, 30], [-0.225, 0, 0.15, 0.45, 0.725, 0.975, 1.2, 1.45, 1.675],
            lambda a: 1.17 * np.sign(a) * np.cos(a))
CD = tabela([-10, -3, 0, 5, 10, 15, 20, 25, 30], [0.15, 0.08, 0.10, 0.15, 0.26, 0.39, 0.57, 0.75, 0.92],
            lambda a: 1.17 * abs(np.sin(a)))
CM = tabela([-10, -5, -3, 0, 3, 6, 9, 12, 15, 20, 23, 26, 30],
            [-0.038, -0.022, -0.014, -0.006, -0.006, -0.002, 0, 0.01, 0.022, 0.044, 0.06, 0.084, 0.11],
            lambda a: 0)
ROLAGEM_ALFA = np.array([*range(-5, 16), 30]) * GRAUS
ROLAGEM_RAZAO = np.array([0, 0.17, 0.35, 0.69, 1.04, 2])
ROLAGEM = np.array([
    [-12, -12, -4, -8, -8, -8, 4, 4, 4, 8, 4, 8, -4, 0, 0, 4, 0, 0, 4, -20, -12, -30],
    [-12, -12, -16, -16, -12, -4, 4, 8, 8, 16, 4, 20, 4, 16, 20, 20, 20, 12, 12, 0, -12, -30],
    [-12, -16, -4, -28, -16, -16, -4, 4, 4, 8, 4, 8, 12, 8, 20, 28, 32, 24, 28, 4, -12, -30],
    [-56, -64, -64, -68, -64, -64, -52, -64, -28, -28, -40, -20, -40, -20, -16, 0, 0, 0, 0, -20, -48, -30],
    [-112, -132, -120, -132, -120, -112, -112, -108, -128, -104, -96, -68, -72, -76, -52, -48, -48, -28, -32, -48, -64, -30],
    [-172, -192, -180, -192, -180, -172, -172, -168, -188, -164, -136, -100, -104, -108, -84, -80, -80, -60, -48, -64, -80, -30],
]) * 1e-4
CRR = RectBivariateSpline(ROLAGEM_RAZAO, ROLAGEM_ALFA, ROLAGEM, kx=1, ky=1, s=0)


def derivada(t, e, ar):
    """Estado no referencial da tese: x à frente, y à direita, z para baixo."""
    vx, vy, vz, f, th, fd, thd, gd = e[3:11]
    st, ct, sf, cf = np.sin(th), np.cos(th), np.sin(f), np.cos(f)
    T = np.array([[ct, st * sf, -st * cf], [0, cf, sf], [st, -ct * sf, ct * cf]])
    c3 = T[2]
    vel = np.array([vx, vy, vz]) - ar
    v = np.linalg.norm(vel)
    normal = vel @ c3
    vp = vel - normal * c3
    uvp = vp / np.linalg.norm(vp)
    lado = np.cross(c3, uvp)
    alfa = np.arctan(normal / np.linalg.norm(vp))
    q = 0.5 * RHO * v * v * AREA
    w = T.T @ np.array([fd * ct, thd, fd * st + gd])
    giro = w @ c3
    razao = D * giro / (2 * v)
    rolagem = np.sign(razao) * CRR(min(abs(razao), 2), alfa)[0, 0]
    u = vel / v
    forca = q * (CL(alfa) * -np.cross(u, lado) - CD(alfa) * u) + np.array([0, 0, M * G])
    m = T @ (q * D * ((rolagem + CRP * (w @ uvp)) * uvp + (CM(alfa) + CMQ * (w @ lado)) * lado))
    m[2] += CNR * giro * q * D
    fdd = (m[0] + 2 * I_PLANO * thd * fd * st - I_GIRO * thd * (fd * st + gd)) / I_PLANO / ct
    thdd = (m[1] + I_GIRO * fd * ct * (fd * st + gd) - I_PLANO * fd * fd * ct * st) / I_PLANO
    gdd = (m[2] - I_GIRO * (fdd * st + thd * fd * ct)) / I_GIRO
    return [vx, vy, vz, *(forca / M), fd, thd, fdd, thdd, gdd]


def voar(e0, ar=(0, 0, 0), fim=12):
    def chao(t, e, ar):
        inclinado = np.sqrt(max(0, 1 - (np.cos(e[7]) * np.cos(e[6])) ** 2))
        return -e[2] - D / 2 * inclinado
    chao.terminal = True
    chao.direction = -1
    return solve_ivp(derivada, (0, fim), e0, method="DOP853", rtol=1e-9, atol=1e-10, events=chao,
                     dense_output=True, args=(np.array(ar, float),))


def sem_bambolear(e0, ar=(0, 0, 0)):
    """Ajusta a rotação inicial para o disco sair liso, do jeito que uma pessoa boa lança."""
    e = np.array(e0, float)
    for _ in range(40):
        d = derivada(0, e, np.array(ar, float))
        # em regime, a aceleração é quase zero; o par de velocidades responde trocado, como todo pião
        k = I_GIRO * e[10] / I_PLANO
        e[8] -= d[9] / k
        e[9] += d[8] / k
    return e


def lancar(v, subida, nariz, rolagem, giro, altura=1.0, ar=(0, 0, 0)):
    """Ângulos em graus. Giro positivo aqui é horário visto de cima (backhand de destro)."""
    s, th, f = subida * GRAUS, (subida + nariz) * GRAUS, rolagem * GRAUS
    return sem_bambolear([0, 0, -altura, v * np.cos(s), 0, -v * np.sin(s), f, th, 0, 0, giro], ar)


def meu(p):
    """Para os eixos do projeto: x à direita, y à frente, z para cima."""
    return [round(float(p[1]), 4), round(float(p[0]), 4), round(float(-p[2]), 4)]


def registro(nome, e0, ar=(0, 0, 0), extra=None):
    s = voar(e0, ar)
    th, f = e0[7], e0[6]
    c3 = np.array([np.sin(th), -np.cos(th) * np.sin(f), np.cos(th) * np.cos(f)])
    ts = np.append(np.arange(0, s.t[-1], 0.25), s.t[-1])
    ps = s.sol(ts)
    return {
        "nome": nome,
        "partida": {"p": meu(e0[:3]), "v": meu(e0[3:6]), "n": meu(-c3), "giro": -float(e0[10] + e0[8] * np.sin(th))},
        "ar": [ar[1], ar[0]],
        "tempo": round(float(s.t[-1]), 4),
        "pontos": [[round(float(t), 4), *meu(ps[:3, i])] for i, t in enumerate(ts)],
        **(extra or {}),
    }


if __name__ == "__main__":
    # o voo simulado da figura 2-9 da tese: 25 m, 2,55 m de altura, 3,5 s, curva à direita e depois volta
    fig = [0.001, 0.001, -1, 14 * np.cos(0.105), 0, -14 * np.sin(0.105), 0, 0.192, 0.001, 0.001, 50]
    parede = lancar(16, 30, 8, 0, 64)
    casos = [
        registro("figura 2-9 da tese", sem_bambolear(fig), extra={"publicado": {"distancia": 25, "pico": 2.55, "tempo": 3.5}}),
        registro("backhand chato e forte", lancar(20, 6, 4, 0, 80)),
        registro("forehand chato e forte", lancar(20, 6, 4, 0, -80)),
        registro("backhand inclinado para fora", lancar(18, 8, 5, -25, 72)),
        registro("forehand por dentro", lancar(18, 8, 5, -25, -72)),
        registro("flutua, nariz para cima", lancar(12, 12, 9, 0, 50)),
        registro("contra o vento", lancar(18, 6, 3, 0, 72, ar=(-5, 2, 0)), ar=(-5, 2, 0)),
        registro("nariz lá em cima, estola e volta", parede),
    ]
    json.dump({"fonte": "referencia/gerar.py", "voos": casos}, sys.stdout, ensure_ascii=False, indent=1)
