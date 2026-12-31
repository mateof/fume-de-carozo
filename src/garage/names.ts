export const NAME_LENGTH = 10;

const NAMES = ['Iria', 'Anxo', 'Noa', 'Xurxo', 'Carme', 'Martiño', 'Lúa', 'Iago', 'Aldara', 'Paio', 'Catuxa', 'Telmo'];

export function keepLetters(text: string): string {
  const letters = text.normalize('NFC').replace(/[^\p{L}\p{M} '-]/gu, '');
  return [...letters.replace(/ +/g, ' ').trimStart()].slice(0, NAME_LENGTH).join('');
}

export function nextName(current: string): string {
  return NAMES[(NAMES.indexOf(current) + 1) % NAMES.length];
}
