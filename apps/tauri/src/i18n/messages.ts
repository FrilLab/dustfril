import { messageTemplates } from './dictionaries';
import type { Translate } from './language';

/** Parts that are sentences themselves. Every other part is a name or a value. */
const nested = new Set(['reason', 'source', 'impact', 'noun']);

const patterns = messageTemplates.map((template) => {
  const names: string[] = [];
  const source = template
    .split(/(\{\w+\})/)
    .map((part) => {
      if (/^\{\w+\}$/.test(part)) {
        names.push(part.slice(1, -1));
        return '(.+?)';
      }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('');
  return { template, names, expression: new RegExp(`^${source}$`, 's') };
});

/**
 * Translates a sentence Core composed in English. Values such as paths and
 * names stay as they are, and an unknown sentence is shown in English.
 */
export function translateMessage(t: Translate, message: string): string {
  const exact = t(message);
  if (exact !== message) {
    return exact;
  }
  for (const { template, names, expression } of patterns) {
    const match = expression.exec(message);
    if (match) {
      return t(
        template,
        Object.fromEntries(
          names.map((name, index) => {
            const value = match[index + 1];
            return [name, nested.has(name) ? translateMessage(t, value) : value];
          }),
        ),
      );
    }
  }
  return message;
}

/** Translates an error of the form `reason: path`. Only the reason is a sentence. */
export function translatePathError(t: Translate, message: string): string {
  const separator = message.indexOf(': ');
  return separator === -1
    ? t(message)
    : `${t(message.slice(0, separator))}${message.slice(separator)}`;
}
