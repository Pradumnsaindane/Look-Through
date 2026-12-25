import React from 'react';
import { parseBlocks, sanitizeHref, slugifyHeading } from './markdownUtils';


function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let k = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    if (match[1] !== undefined) {
      const href = sanitizeHref(match[2] || '');
      if (href) {
        nodes.push(<a key={`${keyPrefix}-l-${k++}`} href={href} target="_blank" rel="noopener noreferrer" className="wr-inline-link">{match[1]}</a>);
      } else {
        nodes.push(<span key={`${keyPrefix}-l-${k++}`}>{match[1]}</span>);
      }
    } else if (match[3] !== undefined) {
      nodes.push(<code key={`${keyPrefix}-c-${k++}`} className="wr-inline-code">{match[3]}</code>);
    } else if (match[4] !== undefined) {
      nodes.push(<strong key={`${keyPrefix}-b-${k++}`}>{match[4]}</strong>);
    } else if (match[5] !== undefined) {
      nodes.push(<em key={`${keyPrefix}-i-${k++}`}>{match[5]}</em>);
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes.length ? nodes : [text];
}

export function MarkdownDocument({ markdown }: { markdown: string }): React.ReactElement {
  const blocks = parseBlocks(markdown);
  const seen = new Map<string, number>();
  const headingIdFor = (text: string) => {
    const base = slugifyHeading(text);
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}-${n}`;
  };

  return (
    <article className="wr-document" aria-label="Captured content">
      {blocks.map((block, index) => {
        const key = `b-${index}`;
        if (block.type === 'heading') {
          const id = block.level === 1 ? undefined : headingIdFor(block.text);
          const Tag = block.level === 1 ? 'h1' : block.level === 2 ? 'h2' : 'h3';
          return <Tag key={key} id={id} className={`wr-h${block.level}`}>{renderInline(block.text, key)}</Tag>;
        }
        if (block.type === 'paragraph') return <p key={key} className="wr-p">{renderInline(block.text, key)}</p>;
        if (block.type === 'quote') return <blockquote key={key} className="wr-quote">{renderInline(block.text, key)}</blockquote>;
        if (block.type === 'code') return <pre key={key} className="wr-code"><code>{block.text}</code></pre>;
        if (block.type === 'ul') return <ul key={key} className="wr-list">{block.items.map((item, i) => <li key={i}>{renderInline(item, `${key}-${i}`)}</li>)}</ul>;
        if (block.type === 'ol') return <ol key={key} className="wr-list wr-list-ordered">{block.items.map((item, i) => <li key={i}>{renderInline(item, `${key}-${i}`)}</li>)}</ol>;
        return null;
      })}
    </article>
  );
}
