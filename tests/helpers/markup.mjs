// Reading rendered static markup in tests: the text nodes, entities decoded.
const decode = (text) => text.replaceAll('&amp;', '&').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#x27;', "'");

/** Every non-blank text node of `html`, in document order. */
export const textNodes = (html) => html.replace(/<[^>]*>/g, '\n').split('\n').map(decode).filter((text) => text.trim() !== '');

/** The tokens of the text nodes that contain a digit of `pattern` (default: a Latin digit) and are not a handle, a hashtag, or a Latin+digit token. */
export function strayDigitTokens(html, {pattern = /[0-9]/, allow = []} = {}) {
  return textNodes(html).flatMap((node) => node.split(/\s+/)).filter((token) => pattern.test(token)
    && !/^[@#]/.test(token) && !(/[A-Za-z]/.test(token)) && !allow.includes(token));
}

/** The elements of `html` as a tree: `{tag, attrs, style, children}`, with a string for each text node. */
export function markupTree(html) {
  const root = {tag: 'root', attrs: {}, style: {}, children: []}, open = [root];
  for (const token of html.match(/<[^>]*>|[^<]+/g) ?? []) {
    if (token.startsWith('</')) open.pop();
    else if (!token.startsWith('<')) open.at(-1).children.push(decode(token));
    else {
      const attrs = Object.fromEntries([...token.matchAll(/([^\s=<>]+)="([^"]*)"/g)].map((hit) => [hit[1], decode(hit[2])]));
      const style = Object.fromEntries((attrs.style ?? '').split(';').filter(Boolean).map((rule) => [rule.slice(0, rule.indexOf(':')), rule.slice(rule.indexOf(':') + 1)]));
      const node = {tag: token.match(/^<([^\s/>]+)/)[1], attrs, style, children: []};
      open.at(-1).children.push(node);
      if (!token.endsWith('/>') && !['br', 'img', 'input'].includes(node.tag)) open.push(node);
    }
  }
  return root;
}
/** Every element under `node` that passes, each with the elements above it, nearest first. */
export function findAll(node, passes, above = []) {
  return node.children.flatMap((child) => (typeof child === 'string' ? [] : [...(passes(child) ? [{node: child, above: [node, ...above]}] : []), ...findAll(child, passes, [node, ...above])]));
}
export const textOf = (node) => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
