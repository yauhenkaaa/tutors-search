import { formatMoney } from '../format.js';

export function PriceHint({ value, caption = 'ориентир цены' }) {
  return (
    <p className="price">
      <span>{formatMoney(value)}</span>
      <span className="price-note">{caption}</span>
    </p>
  );
}

export function ErrorNote({ children }) {
  if (!children) return null;
  return <p className="error" role="alert">{children}</p>;
}

export function LoadMoreButton({ visible, pending, onClick }) {
  if (!visible) return null;
  return (
    <button type="button" className="button" onClick={onClick} disabled={pending}>
      {pending ? 'Загрузка…' : 'Показать ещё'}
    </button>
  );
}

export function MarkdownText({ text }) {
  const blocks = String(text || '').split(/\n{2,}/);
  return (
    <div className="prose">
      {blocks.map((block, index) => {
        const lines = block.split('\n');
        const first = lines[0] || '';
        if (first.startsWith('### ')) return <h3 key={index}>{first.slice(4)}</h3>;
        if (first.startsWith('## ')) return <h2 key={index}>{first.slice(3)}</h2>;
        if (first.startsWith('# ')) return <h2 key={index}>{first.slice(2)}</h2>;
        if (lines.every((line) => line.trim().startsWith('- '))) {
          return (
            <ul key={index}>
              {lines.map((line, lineIndex) => <li key={lineIndex}>{line.trim().slice(2)}</li>)}
            </ul>
          );
        }
        return <p key={index}>{lines.join('\n')}</p>;
      })}
    </div>
  );
}
