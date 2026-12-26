import { type Badge, uniqueBadges } from '../domain/badges.ts';

export function LineBadge({ line }: { line: Badge }) {
  const round = line.mode === 'METRO';
  return (
    <span
      class={`badge${round ? ' round' : ''}${round && line.label.length > 2 ? ' small' : ''}`}
      style={{ background: `#${line.color}`, color: `#${line.text}` }}
    >
      {line.label}
    </span>
  );
}

export function LineBadges({ lines }: { lines: readonly Badge[] }) {
  return (
    <span class="badges">
      {uniqueBadges(lines).map((line) => (
        <LineBadge key={`${line.mode}${line.label}`} line={line} />
      ))}
    </span>
  );
}
