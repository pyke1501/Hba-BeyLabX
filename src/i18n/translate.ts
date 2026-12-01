import english from './en.json';

const messages: Readonly<Record<string, string>> = english;
const placeholders = /\{(\d+)\}/g;
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const dynamicMessages = Object.keys(messages).flatMap((message) => {
  const parts = message.split(placeholders);
  if (parts.length < 3) return [];
  const pattern = parts.map((part, i) => i % 2 ? '(.+?)' : escapeRegex(part)).join('');
  const positions = parts.filter((_, i) => i % 2).map(Number);
  return [{ matcher: new RegExp(`^${pattern}$`, 's'), message, positions }];
});

export function translate(language: 'vi' | 'en', message: string, ...values: (string | number)[]): string {
  if (language === 'en' && !values.length && !Object.hasOwn(messages, message)) {
    for (const { matcher, message: key, positions } of dynamicMessages) {
      const match = matcher.exec(message);
      if (!match) continue;
      const args: string[] = [];
      positions.forEach((position, index) => { args[position] = match[index + 1]; });
      return translate(language, key, ...args);
    }
  }
  const template = language === 'en' && Object.hasOwn(messages, message) ? messages[message] : message;
  return template.replace(placeholders, (token, position: string) => String(values[Number(position)] ?? token));
}
