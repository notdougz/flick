/** Números sorteados que se repetem: a mesma semente dá sempre a mesma sequência, em qualquer aparelho. */
export class Sorte {
  private a: number;
  private guardado = NaN;

  constructor(semente: number) {
    this.a = semente >>> 0;
  }

  /** entre 0 e 1 (mulberry32) */
  numero(): number {
    this.a = (this.a + 0x6d2b79f5) | 0;
    let t = Math.imul(this.a ^ (this.a >>> 15), 1 | this.a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  entre(de: number, ate: number): number {
    return de + (ate - de) * this.numero();
  }

  /** curva do sino, média 0 e desvio 1 */
  normal(): number {
    if (!Number.isNaN(this.guardado)) {
      const v = this.guardado;
      this.guardado = NaN;
      return v;
    }
    const r = Math.sqrt(-2 * Math.log(1 - this.numero()));
    const a = 2 * Math.PI * this.numero();
    this.guardado = r * Math.sin(a);
    return r * Math.cos(a);
  }
}
