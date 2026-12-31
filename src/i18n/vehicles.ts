import type { VehicleId } from '../sim/vehicles';
import type { Language } from './messages';

export interface VehicleText {
  kind: string;
  trait: string;
  line: string;
}

export const VEHICLE_NAMES: Record<VehicleId, string> = {
  lura: 'Lura',
  centola: 'Centola',
  tractor: 'Tractor',
  tractorino: 'Tractoriño',
  carretilla: 'Carretilla',
  elevadora: 'Elevadora do peirao',
  carro: 'Carro de vacas',
  furgoneta: 'Furgoneta do peixe',
  dorna: 'Dorna',
  horreo: 'Hórreo',
  motocarro: 'Motocarro da feira',
  pota: 'Pota do polbo',
};

export const VEHICLE_TEXTS: Record<Language, Record<VehicleId, VehicleText>> = {
  gl: {
    lura: {
      kind: '',
      trait: 'Sen punto forte nin frouxo.',
      line: 'Vale para todo.',
    },
    centola: {
      kind: '',
      trait: 'Moita punta; sae a modo.',
      line: 'Baixa, ancha e con présa.',
    },
    tractor: {
      kind: '',
      trait: 'Pesado, o mellor fóra do asfalto e na neve; pouca punta.',
      line: 'Se hai lama, mellor.',
    },
    tractorino: {
      kind: '',
      trait: 'Xiro fino; pouca punta.',
      line: 'Xira nunha leira pequena.',
    },
    carretilla: {
      kind: '',
      trait: 'Moi lixeira: nos choques sae despedida.',
      line: 'Sae coma un foguete. E voa igual.',
    },
    elevadora: {
      kind: '',
      trait: 'Xiro moi pechado; a menor punta.',
      line: 'Dá a volta nunha baldosa.',
    },
    carro: {
      kind: '',
      trait: 'Turbo longo; arrinca con calma.',
      line: 'Marela e Teixa tiran coma ninguén.',
    },
    furgoneta: {
      kind: '',
      trait: 'Rápida; nas curvas hai que frear.',
      line: 'O peixe ten que chegar fresco.',
    },
    dorna: {
      kind: '',
      trait: 'Perde moi pouco nas pozas; acelera pouco.',
      line: 'Que chova, que chova.',
    },
    horreo: {
      kind: '',
      trait: 'O máis pesado, non o move ninguén; tarda en arrincar.',
      line: 'Arrincar, arrinca. Parar xa é outra cousa.',
    },
    motocarro: {
      kind: '',
      trait: 'Lixeiro; turbo curto.',
      line: 'Lixeiro, e cos grelos a bordo.',
    },
    pota: {
      kind: '',
      trait: 'O derrape carga antes; na recta mollada esvara.',
      line: 'Derrapa ata o punto xusto de cocción.',
    },
  },
  es: {
    lura: {
      kind: 'Calamar',
      trait: 'Sin punto fuerte ni flojo.',
      line: 'Vale para todo.',
    },
    centola: {
      kind: 'Centollo',
      trait: 'Mucha punta; sale despacio.',
      line: 'Baja, ancha y con prisa.',
    },
    tractor: {
      kind: '',
      trait: 'Pesado, el mejor fuera del asfalto y en la nieve; poca punta.',
      line: 'Si hay barro, mejor.',
    },
    tractorino: {
      kind: 'Tractorcito con remolque',
      trait: 'Giro fino; poca punta.',
      line: 'Gira en una huerta pequeña.',
    },
    carretilla: {
      kind: '',
      trait: 'Muy ligera: en los choques sale despedida.',
      line: 'Sale como un cohete. Y vuela igual.',
    },
    elevadora: {
      kind: 'Carretilla elevadora',
      trait: 'Giro muy cerrado; la menor punta.',
      line: 'Da la vuelta en una baldosa.',
    },
    carro: {
      kind: '',
      trait: 'Turbo largo; arranca con calma.',
      line: 'Marela y Teixa tiran como nadie.',
    },
    furgoneta: {
      kind: 'Furgoneta del pescado',
      trait: 'Rápida; en las curvas hay que frenar.',
      line: 'El pescado tiene que llegar fresco.',
    },
    dorna: {
      kind: 'Barca con ruedas',
      trait: 'Pierde muy poco en los charcos; acelera poco.',
      line: 'Que llueva, que llueva.',
    },
    horreo: {
      kind: 'Granero con ruedas',
      trait: 'El más pesado, no lo mueve nadie; tarda en arrancar.',
      line: 'Arrancar, arranca. Parar ya es otra cosa.',
    },
    motocarro: {
      kind: 'Motocarro de la feria',
      trait: 'Ligero; turbo corto.',
      line: 'Ligero, y con los grelos a bordo.',
    },
    pota: {
      kind: 'Olla del pulpo',
      trait: 'El derrape carga antes; en la recta mojada resbala.',
      line: 'Derrapa hasta el punto justo de cocción.',
    },
  },
  en: {
    lura: {
      kind: 'Squid racer',
      trait: 'No strong or weak point.',
      line: 'Good at everything.',
    },
    centola: {
      kind: 'Spider crab racer',
      trait: 'High top speed; slow off the line.',
      line: 'Low, wide and in a hurry.',
    },
    tractor: {
      kind: '',
      trait: 'Heavy, the best off the road and on snow; low top speed.',
      line: 'The muddier the better.',
    },
    tractorino: {
      kind: 'Garden tractor',
      trait: 'Turns neatly; low top speed.',
      line: 'Turns inside a small plot.',
    },
    carretilla: {
      kind: 'Wheelbarrow',
      trait: 'Very light: crashes send it flying.',
      line: 'Starts like a rocket. Flies like one too.',
    },
    elevadora: {
      kind: 'Forklift',
      trait: 'Very tight turns; the lowest top speed.',
      line: 'Turns on a single tile.',
    },
    carro: {
      kind: 'Cow cart',
      trait: 'Long turbo; takes its time to start.',
      line: 'Marela and Teixa pull like no other.',
    },
    furgoneta: {
      kind: 'Fish van',
      trait: 'Fast; you must brake for corners.',
      line: 'The fish must arrive fresh.',
    },
    dorna: {
      kind: 'Boat on wheels',
      trait: 'Loses very little in puddles; weak acceleration.',
      line: 'Let it rain.',
    },
    horreo: {
      kind: 'Granary on wheels',
      trait: 'The heaviest, nobody can shift it; slow to start.',
      line: 'It does start. Stopping is another matter.',
    },
    motocarro: {
      kind: 'Market trike',
      trait: 'Light; short turbo.',
      line: 'Light, with the greens on board.',
    },
    pota: {
      kind: 'Octopus pot',
      trait: 'Drifts charge sooner; slips on wet straights.',
      line: 'Drifts until perfectly cooked.',
    },
  },
};
