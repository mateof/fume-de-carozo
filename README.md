# Fume de Carozo

[Galego](#galego) · [Español](#español) · [English](#english)

![Fume de Carozo](public/cover.png)

## Galego

Carreiras de coches vistas desde arriba, de noite e con chuvia miúda, ao carón dunha ría. Con derrapes, turbo, saltos, aceite e un atallo que cruza a auga. Xógase no navegador, con teclado, mando ou pantalla táctil.

«A fume de carozo» é ir a toda velocidade.

### Como se xoga

Tres voltas ao Peirao Vello contra sete rivais, en tres dificultades.

- **Derrapa** nas curvas: canto máis aguantas, máis pulo levas ao soltar. O fume pasa de branco a amarelo e a laranxa.
- **O turbo** é a mazorca de abaixo. Énchese soa co tempo e moito máis rápido derrapando.
- **O atallo** salta sobre a auga. Sen turbo non chegas.
- **O aceite** quítache o agarre un momento. Mellor non virar.

### Controis

| | Teclado | Mando | Táctil |
| --- | --- | --- | --- |
| Acelerar | ↑ ou W | RT | O coche acelera só |
| Frear e marcha atrás | ↓ ou S | LT | Freo |
| Xirar | ← → ou A D | Panca esquerda ou cruceta | ◀ ▶ |
| Derrapar | Espazo | A ou RB | Derrape |
| Turbo | Maiús ou X | X ou LB | Turbo |
| Volver á pista | R | Y | ↺ |
| Pausa | Esc ou P | Start | II |

Nos axustes hai idioma, volume, calidade gráfica, cámara fixa e movemento reducido. Os axustes e as mellores marcas gárdanse no navegador.

### Compilar

Precisas Node.js 22 ou posterior.

```sh
npm ci
npm run dev
npm run check
```

`npm run check` revisa os tipos, pasa os tests e deixa o xogo en `dist/`. Ese cartafol é estático: podes servilo desde calquera sitio, tamén desde un subcartafol.

### En Trebello

Compila e copia o contido de `dist/` nun cartafol propio dentro do cartafol de xogos do Arcade. A ficha do xogo é `trebello-game.json` e a portada `cover.png`. O xogo non pide nada á rede e funciona aínda que o navegador non lle deixe gardar datos.

A portada debúxaa o propio xogo: con `npm run dev`, abre `/tools/cover/` e descarga a imaxe en `public/cover.png`.

## Español

Carreras de coches vistas desde arriba, de noche y con lluvia fina, junto a una ría. Con derrapes, turbo, saltos, aceite y un atajo que cruza el agua. Se juega en el navegador, con teclado, mando o pantalla táctil.

«A fume de carozo» es ir a toda velocidad.

### Cómo se juega

Tres vueltas al Peirao Vello contra siete rivales, en tres dificultades.

- **Derrapa** en las curvas: cuanto más aguantas, más impulso llevas al soltar. El humo pasa de blanco a amarillo y a naranja.
- **El turbo** es la mazorca de abajo. Se llena sola con el tiempo y mucho más rápido derrapando.
- **El atajo** salta sobre el agua. Sin turbo no llegas.
- **El aceite** te quita el agarre un momento. Mejor no girar.

### Controles

| | Teclado | Mando | Táctil |
| --- | --- | --- | --- |
| Acelerar | ↑ o W | RT | El coche acelera solo |
| Frenar y marcha atrás | ↓ o S | LT | Freno |
| Girar | ← → o A D | Palanca izquierda o cruceta | ◀ ▶ |
| Derrapar | Espacio | A o RB | Derrape |
| Turbo | Mayús o X | X o LB | Turbo |
| Volver a la pista | R | Y | ↺ |
| Pausa | Esc o P | Start | II |

En los ajustes hay idioma, volumen, calidad gráfica, cámara fija y movimiento reducido. Los ajustes y las mejores marcas se guardan en el navegador.

### Compilar

Necesitas Node.js 22 o posterior.

```sh
npm ci
npm run dev
npm run check
```

`npm run check` revisa los tipos, pasa los tests y deja el juego en `dist/`. Esa carpeta es estática: puedes servirla desde cualquier sitio, también desde una subcarpeta.

### En Trebello

Compila y copia el contenido de `dist/` en una carpeta propia dentro de la carpeta de juegos del Arcade. La ficha del juego es `trebello-game.json` y la portada `cover.png`. El juego no pide nada a la red y funciona aunque el navegador no le deje guardar datos.

La portada la dibuja el propio juego: con `npm run dev`, abre `/tools/cover/` y descarga la imagen en `public/cover.png`.

## English

Top-down car racing at night, in fine rain, beside a Galician estuary. With drifts, turbo, jumps, oil and a shortcut across the water. It runs in the browser with keyboard, gamepad or touch.

"A fume de carozo" is Galician for going flat out.

### How to play

Three laps of Peirao Vello against seven rivals, at three difficulty levels.

- **Drift** through corners: the longer you hold it, the bigger the push when you let go. The smoke turns from white to yellow to orange.
- **Turbo** is the corn cob at the bottom. It refills over time, and much faster while drifting.
- **The shortcut** jumps over the water. Without turbo you will not make it.
- **Oil** takes your grip away for a moment. Better not to steer.

### Controls

| | Keyboard | Gamepad | Touch |
| --- | --- | --- | --- |
| Accelerate | ↑ or W | RT | The car accelerates by itself |
| Brake and reverse | ↓ or S | LT | Brake |
| Steer | ← → or A D | Left stick or d-pad | ◀ ▶ |
| Drift | Space | A or RB | Drift |
| Turbo | Shift or X | X or LB | Turbo |
| Back to the track | R | Y | ↺ |
| Pause | Esc or P | Start | II |

Settings cover language, volume, graphics quality, fixed camera and reduced motion. Settings and best times are kept in the browser.

### Building

You need Node.js 22 or later.

```sh
npm ci
npm run dev
npm run check
```

`npm run check` checks types, runs the tests and leaves the game in `dist/`. That folder is static: serve it from anywhere, subfolders included.

### In Trebello

Build and copy the contents of `dist/` into a folder of its own inside the Arcade games folder. The game card is `trebello-game.json` and the cover is `cover.png`. The game asks nothing from the network and works even when the browser will not let it save data.

The game draws its own cover: with `npm run dev`, open `/tools/cover/` and save the image as `public/cover.png`.

## Licenza · Licencia · License

[MIT](LICENSE)
