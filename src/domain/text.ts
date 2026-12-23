/** Forme de comparaison : sans casse, sans accents, sans espaces autour. */
export const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();

export const clip = (text: unknown, max: number) =>
  String(text ?? '')
    .trim()
    .slice(0, max);
