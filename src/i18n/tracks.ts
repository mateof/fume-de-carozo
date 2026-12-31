import type { TrackId } from '../sim/track/types';
import type { Language } from './messages';

export const TRACK_NAMES: Record<TrackId, string> = {
  'peirao-vello': 'Peirao Vello',
  bertoa: 'Polígono de Bértoa',
  'estrada-do-cabo': 'Estrada do Cabo',
};

export const TRACK_PLACES: Record<Language, Record<TrackId, string>> = {
  gl: {
    'peirao-vello': 'Peirao dunha ría',
    bertoa: 'Circuíto pechado, Carballo',
    'estrada-do-cabo': 'Corme, Costa da Morte',
  },
  es: {
    'peirao-vello': 'Muelle de una ría',
    bertoa: 'Circuito cerrado, Carballo',
    'estrada-do-cabo': 'Corme, Costa da Morte',
  },
  en: {
    'peirao-vello': 'Pier on an estuary',
    bertoa: 'Closed circuit, Carballo',
    'estrada-do-cabo': 'Corme, Costa da Morte',
  },
};
