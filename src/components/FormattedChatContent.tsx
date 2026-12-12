import type { ReactNode } from 'react';

function renderInlineFormatting(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = regex.exec(text);
  let key = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={key++} className="font-semibold text-slate-900 dark:text-white">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={key++}
          className="px-1 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 font-mono-num text-[12px]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    }
    lastIndex = match.index + token.length;
    match = regex.exec(text);
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

export function FormattedChatContent({
  content,
  isUser = false,
}: {
  content: string;
  isUser?: boolean;
}) {
  if (isUser) {
    return <div className="whitespace-pre-wrap">{content}</div>;
  }

  const lines = content.split('\n');
  const blocks: ReactNode[] = [];
  let listItems: { ordered: boolean; text: string }[] = [];
  let blockKey = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].ordered;
    const items = listItems;
    listItems = [];
    if (isOrdered) {
      blocks.push(
        <ol key={blockKey++} className="list-decimal pl-5 space-y-1">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineFormatting(item.text)}</li>
          ))}
        </ol>,
      );
    } else {
      blocks.push(
        <ul key={blockKey++} className="list-disc pl-5 space-y-1">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineFormatting(item.text)}</li>
          ))}
        </ul>,
      );
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushList();
      blocks.push(
        <div
          key={blockKey++}
          className="font-display text-sm font-semibold text-slate-900 dark:text-white pt-1"
        >
          {renderInlineFormatting(headingMatch[1])}
        </div>,
      );
      continue;
    }

    const bulletMatch = line.match(/^(?:[-*]|\u2022)\s+(.+)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listItems[0].ordered) flushList();
      listItems.push({ ordered: false, text: bulletMatch[1] });
      continue;
    }

    const orderedMatch = line.match(/^\d+\.\s+(.+)$/);
    if (orderedMatch) {
      if (listItems.length > 0 && !listItems[0].ordered) flushList();
      listItems.push({ ordered: true, text: orderedMatch[1] });
      continue;
    }

    flushList();
    blocks.push(
      <p key={blockKey++} className="leading-relaxed">
        {renderInlineFormatting(line)}
      </p>,
    );
  }

  flushList();

  return <div className="space-y-2">{blocks}</div>;
}
