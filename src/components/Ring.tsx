// The metal ring that holds a stack of cards together (spec: 視覺設計). It is drawn twice: a full
// ring behind the card, and the half that comes through the hole in front of it.

export function Ring({ className }: { className: string }) {
  return (
    <>
      <svg className={`ring ring-back ${className}`} viewBox="-50 -50 100 100" aria-hidden="true">
        <circle r="44" />
      </svg>
      <svg className={`ring ring-front ${className}`} viewBox="-50 -50 100 100" aria-hidden="true">
        <path d="M44 0A44 44 0 0 0-44 0" />
      </svg>
    </>
  );
}
