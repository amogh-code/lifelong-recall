export interface Stop {
  id: string;
  /** Years before now. Left out for walks made from your own text. */
  ago?: number;
  when: string;
  title: string;
  line: string;
  /** Carve these words instead of a drawing. */
  carve?: string;
}
export interface Act { name: string; from: number; light: [number, number, number]; touch: "rub" | "strike" | "hold" }
export interface Walk { id: string; title: string; acts: Act[]; stops: Stop[] }
