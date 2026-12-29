// Minimal XML well-formedness checker for the SVG we author: balanced tags, quoted attributes, one root.
// Not a full parser (no DTD or entity expansion). Returns null when fine, otherwise an error string.
export function checkWellFormed(src) {
  const stack = [];
  let roots = 0;
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[A-Za-z_:][\w:.-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>|[<>]/g;
  let m; let last = 0;
  const between = (a, b) => src.slice(a, b);
  while ((m = re.exec(src))) {
    const gap = between(last, m.index);
    if (stack.length === 0 && gap.trim() !== '') return `text outside root near offset ${last}`;
    last = m.index + m[0].length;
    if (m[0] === '<' || m[0] === '>') return `stray "${m[0]}" at offset ${m.index}`;
    if (m[2] === undefined) continue;
    const [, closing, name, , selfClose] = m;
    if (closing) {
      if (stack.pop() !== name) return `mismatched </${name}> at offset ${m.index}`;
    } else {
      if (stack.length === 0) roots++;
      if (!selfClose) stack.push(name);
    }
  }
  if (stack.length) return `unclosed <${stack[stack.length - 1]}>`;
  if (roots !== 1) return `expected 1 root element, found ${roots}`;
  if (between(last).trim() !== '') return 'trailing text after root';
  // Entities: only the five predefined plus numeric are allowed.
  const bad = src.match(/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/);
  if (bad) return 'bare ampersand';
  return null;
}
