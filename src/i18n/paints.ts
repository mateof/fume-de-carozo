import type { PaintId } from '../garage/paints';
import type { Language } from './messages';

export const PAINT_NAMES: Record<Language, Record<PaintId, string>> = {
  gl: {
    maize: 'Amarelo millo',
    orange: 'Laranxa',
    red: 'Vermello',
    pink: 'Rosa',
    violet: 'Violeta',
    blue: 'Azul',
    turquoise: 'Turquesa',
    green: 'Verde',
    foam: 'Branco',
    black: 'Negro',
  },
  es: {
    maize: 'Amarillo maíz',
    orange: 'Naranja',
    red: 'Rojo',
    pink: 'Rosa',
    violet: 'Violeta',
    blue: 'Azul',
    turquoise: 'Turquesa',
    green: 'Verde',
    foam: 'Blanco',
    black: 'Negro',
  },
  en: {
    maize: 'Corn yellow',
    orange: 'Orange',
    red: 'Red',
    pink: 'Pink',
    violet: 'Violet',
    blue: 'Blue',
    turquoise: 'Turquoise',
    green: 'Green',
    foam: 'White',
    black: 'Black',
  },
};
