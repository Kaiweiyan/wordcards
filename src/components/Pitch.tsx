import { pitchOf } from '../domain/pitch';

/** Text with its pitch accent: a line over the high part, then the number. */
export function Pitch({ text, accent }: { text: string; accent?: string }) {
  if (!accent) return text;
  return (
    <span>
      {pitchOf(text, accent)?.map((mora, i) => (
        <span
          key={i}
          className={mora.high ? `pitch-high${mora.drop ? ' pitch-drop' : ''}` : undefined}
        >
          {mora.text}
        </span>
      )) ?? text}
      <span className="pitch-number">{accent}</span>
    </span>
  );
}
