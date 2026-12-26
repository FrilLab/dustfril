/// <reference types="vite/client" />
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { ja, ko } from './dictionaries';
import { translatorFor } from './language';
import { translateMessage } from './messages';

const pages = import.meta.glob<string>(
  ['../**/*.{ts,tsx}', '!../**/*.test.*', '!../test/**', '!../i18n/**'],
  { query: '?raw', import: 'default', eager: true },
);
const core = import.meta.glob<string>(
  ['../../../../crates/core/src/**/*.rs', '!**/tests.rs', '!**/tests/**'],
  { query: '?raw', import: 'default', eager: true },
);

/** Names that are the same in every language, and texts that are not words. */
const names = new Set(['GitHub Actions', 'English', 'CVSS', 'Docker', 'DustFril', 'GB']);

/** Attributes and properties whose text the user sees or hears. */
const visible = /^(aria-label|title|placeholder|label|description|empty|action|detail|heading)$/;

/** Text in the user interface that no dictionary has. */
function untranslated(path: string, code: string): string[] {
  const file = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true);
  const missing: string[] = [];
  const check = (found: string) => {
    const key = found.replace(/\s+/g, ' ').trim();
    // A lone lowercase word is a value such as the tone of a badge.
    if (/[A-Za-z]{2}/.test(key) && !/^[a-z]+$/.test(key) && !names.has(key) && !(key in ko && key in ja)) {
      missing.push(`${path}: ${key}`);
    }
  };
  const literals = (node: ts.Node) => {
    if (ts.isStringLiteralLike(node)) {
      check(node.text);
    } else if (ts.isTemplateExpression(node)) {
      check(node.head.text);
      node.templateSpans.forEach((span) => check(span.literal.text));
    } else if (ts.isConditionalExpression(node)) {
      literals(node.whenTrue);
      literals(node.whenFalse);
    } else if (ts.isParenthesizedExpression(node) || ts.isJsxExpression(node)) {
      ts.forEachChild(node, literals);
    }
  };
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) {
      check(node.text);
    } else if (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent)) {
      literals(node);
    } else if (ts.isJsxAttribute(node) && visible.test(node.name.getText()) && node.initializer) {
      literals(node.initializer);
    } else if (ts.isPropertyAssignment(node) && visible.test(node.name.getText())) {
      literals(node.initializer);
    } else if (ts.isCallExpression(node) && node.expression.getText() === 't') {
      node.arguments.slice(0, 1).forEach(literals);
    } else if (ts.isCallExpression(node) && node.expression.getText() === 'countLabel') {
      node.arguments.slice(2).forEach(literals);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return missing;
}

describe('translations', () => {
  it('cover every text of the user interface', () => {
    expect(Object.keys(pages).length).toBeGreaterThan(50);
    const missing = Object.entries(pages).flatMap(([path, code]) => untranslated(path, code));
    expect([...new Set(missing)]).toEqual([]);
  });

  it('notices a text without a translation', () => {
    const example = (jsx: string) => untranslated('x.tsx', `const x = ${jsx};`);
    for (const jsx of [
      '<p>Something new</p>',
      '<p aria-label="Something new" />',
      "<p>{open ? 'Something new' : t('Cancel')}</p>",
      "<p>{t('Something new')}</p>",
      '<p title={`Something new ${count}`} />',
    ]) {
      expect(example(jsx)).toEqual(['x.tsx: Something new']);
    }
  });

  // Core composes its sentences in English. Reports of malformed files are
  // technical and stay that way, but they do not end like a sentence.
  it('cover the sentences of Core', () => {
    const t = translatorFor('ko');
    expect(Object.keys(core).length).toBeGreaterThan(50);
    const missing = Object.entries(core).flatMap(([path, file]) => {
      const code = file.split('#[cfg(test)]\nmod tests')[0].replace(/^\s*\/\/.*$/gm, '');
      return [...code.matchAll(/"((?:[^"\\\n]|\\.|\\\n\s*)*)"/g)]
        .map(([, literal]) => literal.replace(/\\\n\s*/g, '').replace(/\\"/g, '"'))
        .filter((sentence) => /^[A-Z][^{}]* .*[a-z)]\.$/.test(sentence))
        .map((sentence) => sentence.replace(/\{[^}]*\}/g, '7'))
        .filter((sentence) => translateMessage(t, sentence) === sentence)
        .map((sentence) => `${path}: ${sentence}`);
    });
    expect(missing).toEqual([]);
  });
});
