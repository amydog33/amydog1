import { useMemo } from 'react';
import type { FileLanguage } from '../types/netboxkit';

interface CodeViewerProps {
  content: string;
  language: FileLanguage;
  searchQuery: string;
}

interface Token {
  text: string;
  className?: string;
}

function tokenizeLine(line: string, language: FileLanguage): Token[] {
  if (!line) return [{ text: '' }];

  if (language === 'html') {
    if (/^\s*<!--/.test(line)) return [{ text: line, className: 'text-slate-400 italic' }];
    const tokens: Token[] = [];
    const regex = /(<\/?[a-zA-Z0-9-]+|\/?>|"[^"]*"|\b(?:class|id|type|value|placeholder|href|rel|target|charset|name|content|lang|data-[a-z-]+)=)/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        tokens.push({ text: line.slice(lastIndex, match.index), className: 'text-slate-200' });
      }
      const val = match[0];
      if (val.startsWith('<') || val.endsWith('>')) {
        tokens.push({ text: val, className: 'text-sky-300' });
      } else if (val.startsWith('"')) {
        tokens.push({ text: val, className: 'text-emerald-300' });
      } else {
        tokens.push({ text: val, className: 'text-amber-200' });
      }
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < line.length) {
      tokens.push({ text: line.slice(lastIndex), className: 'text-slate-200' });
    }
    return tokens;
  }

  if (language === 'javascript') {
    if (/^\s*\/\//.test(line)) return [{ text: line, className: 'text-slate-400 italic' }];
    const tokens: Token[] = [];
    const regex = /("([^"\\]|\\.)*"|'[^']*'|\b(?:export|default|async|function|const|let|var|if|else|return|new|await|try|catch|true|false|null)\b)/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        tokens.push({ text: line.slice(lastIndex, match.index), className: 'text-slate-200' });
      }
      const val = match[0];
      if (val.startsWith('"') || val.startsWith("'")) {
        tokens.push({ text: val, className: 'text-emerald-300' });
      } else {
        tokens.push({ text: val, className: 'text-sky-300 font-medium' });
      }
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < line.length) {
      tokens.push({ text: line.slice(lastIndex), className: 'text-slate-200' });
    }
    return tokens;
  }

  if (language === 'dockerfile') {
    if (/^\s*#/.test(line)) return [{ text: line, className: 'text-slate-400 italic' }];
    const m = line.match(/^(\s*)(FROM|ARG|ENV|RUN|WORKDIR|CMD|COPY|ADD|ENTRYPOINT|EXPOSE)(\s+)(.*)$/);
    if (m) {
      return [
        { text: m[1] },
        { text: m[2], className: 'text-sky-300 font-semibold' },
        { text: m[3] },
        { text: m[4], className: 'text-emerald-200' },
      ];
    }
    return [{ text: line, className: 'text-slate-200' }];
  }

  if (language === 'bash') {
    if (/^\s*#/.test(line)) {
      return [{ text: line, className: 'text-slate-400 italic' }];
    }
    const tokens: Token[] = [];
    const regex = /("([^"\\]|\\.)*"|'[^']*'|\$\{?[a-zA-Z_][a-zA-Z0-9_:-]*\}?|\b(?:set|readonly|local|if|then|else|elif|fi|for|in|do|done|while|case|esac|function|return|exit|command|curl|wget|sha256sum|install|systemctl|awk|grep|sed|cat|chmod|mkdir|rm|echo|printf|read|source|true|false)\b)/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        tokens.push({ text: line.slice(lastIndex, match.index), className: 'text-slate-200' });
      }
      const val = match[0];
      if (val.startsWith('"') || val.startsWith("'")) {
        tokens.push({ text: val, className: 'text-emerald-300' });
      } else if (val.startsWith('$')) {
        tokens.push({ text: val, className: 'text-amber-300' });
      } else {
        tokens.push({ text: val, className: 'text-sky-300 font-medium' });
      }
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < line.length) {
      tokens.push({ text: line.slice(lastIndex), className: 'text-slate-200' });
    }
    return tokens;
  }

  if (language === 'json') {
    const tokens: Token[] = [];
    const regex = /("(?:[^"\\]|\\.)*"\s*:)|("(?:[^"\\]|\\.)*")|\b(true|false|null)\b|(-?\d+(?:\.\d+)?)/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        tokens.push({ text: line.slice(lastIndex, match.index), className: 'text-slate-400' });
      }
      if (match[1]) {
        const colonIdx = match[1].lastIndexOf(':');
        tokens.push({ text: match[1].slice(0, colonIdx), className: 'text-sky-300' });
        tokens.push({ text: match[1].slice(colonIdx), className: 'text-slate-400' });
      } else if (match[2]) {
        tokens.push({ text: match[2], className: 'text-emerald-300' });
      } else if (match[3]) {
        tokens.push({ text: match[3], className: 'text-purple-300' });
      } else if (match[4]) {
        tokens.push({ text: match[4], className: 'text-amber-300' });
      }
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < line.length) {
      tokens.push({ text: line.slice(lastIndex), className: 'text-slate-400' });
    }
    return tokens;
  }

  if (language === 'ini') {
    if (/^\s*#/.test(line)) return [{ text: line, className: 'text-slate-400 italic' }];
    if (/^\s*\[[^\]]+\]\s*$/.test(line)) return [{ text: line, className: 'text-sky-300 font-semibold' }];
    const eqIdx = line.indexOf('=');
    if (eqIdx > 0) {
      return [
        { text: line.slice(0, eqIdx), className: 'text-amber-200' },
        { text: '=', className: 'text-slate-400' },
        { text: line.slice(eqIdx + 1), className: 'text-emerald-300' },
      ];
    }
    return [{ text: line, className: 'text-slate-200' }];
  }

  if (language === 'yaml') {
    if (/^\s*#/.test(line)) return [{ text: line, className: 'text-slate-400 italic' }];
    const match = line.match(/^(\s*-?\s*)([a-zA-Z0-9_-]+)(:)(.*)$/);
    if (match) {
      return [
        { text: match[1], className: 'text-slate-400' },
        { text: match[2], className: 'text-sky-300' },
        { text: match[3], className: 'text-slate-400' },
        { text: match[4], className: 'text-emerald-300' },
      ];
    }
    return [{ text: line, className: 'text-slate-200' }];
  }

  if (language === 'markdown') {
    if (/^#{1,3}\s/.test(line)) return [{ text: line, className: 'text-sky-300 font-semibold' }];
    if (/^```/.test(line)) return [{ text: line, className: 'text-amber-300' }];
    if (/^\s*[-*]\s/.test(line)) return [{ text: line, className: 'text-slate-200' }];
    return [{ text: line, className: 'text-slate-300' }];
  }

  if (language === 'text' && /^\s*#/.test(line)) {
    return [{ text: line, className: 'text-slate-400 italic' }];
  }
  const shaMatch = line.match(/^([0-9a-f]{64})(\s+)(.+)$/);
  if (shaMatch) {
    return [
      { text: shaMatch[1], className: 'text-amber-300' },
      { text: shaMatch[2] },
      { text: shaMatch[3], className: 'text-emerald-300' },
    ];
  }
  return [{ text: line, className: 'text-slate-200' }];
}

export function CodeViewer({ content, language, searchQuery }: CodeViewerProps) {
  const lines = useMemo(() => content.replace(/\n$/, '').split('\n'), [content]);
  const query = searchQuery.trim().toLowerCase();

  return (
    <div className="code-scroll h-full overflow-auto bg-[#0f172a] font-mono text-[13px] leading-6 text-slate-200">
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((line, idx) => {
            const isHit = Boolean(query && line.toLowerCase().includes(query));
            const tokens = tokenizeLine(line, language);
            return (
              <tr
                key={idx}
                className={isHit ? 'bg-blue-500/20' : 'hover:bg-white/[0.03]'}
              >
                <td
                  aria-hidden="true"
                  className="sticky left-0 w-12 select-none border-r border-slate-800/80 bg-[#0f172a] pr-3 pl-3 text-right text-xs text-slate-500 tabular-nums align-top"
                >
                  {idx + 1}
                </td>
                <td className="whitespace-pre pl-4 pr-6 align-top">
                  {tokens.map((t, ti) => (
                    <span key={ti} className={t.className}>
                      {t.text}
                    </span>
                  ))}
                  {line === '' ? '\u200b' : ''}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
