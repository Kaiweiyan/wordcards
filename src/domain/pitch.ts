// Japanese pitch accent (spec: 多語言, 重音).

export interface Mora {
  text: string;
  high: boolean;
  /** the voice drops right after this one */
  drop: boolean;
}

/** One or more numbers, as typed on any keyboard. */
export const ACCENT_PATTERN = '\\s*[0-9０-９]+(\\s*[,，、]\\s*[0-9０-９]+)*\\s*';

/** `１、０` becomes `1,0`. */
export const cleanAccent = (accent = ''): string | undefined =>
  accent
    .normalize('NFKC')
    .replace(/[\s,、]+/g, ',')
    .replace(/^,|,$/g, '') || undefined;

/**
 * Which parts are high. A small kana belongs to the one before it, while っ, ー and ん count as
 * their own. Of several accents the first is used. Undefined when the text is not all kana.
 */
export function pitchOf(text: string, accent: string): Mora[] | undefined {
  const at = Number.parseInt(accent, 10);
  if (Number.isNaN(at) || !/^[\u3041-\u309f\u30a0-\u30ff\s]+$/.test(text)) return undefined;
  let count = 0;
  return (text.match(/[・\s]|[^・\s][ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ]*/g) ?? []).map(
    (part) => {
      if (!/[・\s]/.test(part)) count++;
      return {
        text: part,
        high: at === 1 ? count === 1 : count > 1 && (at === 0 || count <= at),
        drop: count === at && !/[・\s]/.test(part),
      };
    },
  );
}
