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
| Acelerar | ↑ ou W | RT | O coche acelera só, ou Gas |
| Frear e marcha atrás | ↓ ou S | LT | Freo |
| Xirar | ← → ou A D | Panca esquerda ou cruceta | ◀ ▶ ou panca |
| Derrapar | Espazo | A ou RB | Derrape |
| Turbo | Maiús ou X | X ou LB | Turbo |
| Volver á pista | R | Y | ↺ |
| Pausa | Esc ou P | Start | II |

#### Mandos

Os nomes da táboa son os dun mando de Xbox. Nun de PlayStation son R2, L2, cruz, cadrado, triángulo e Options, e na Steam Deck R2, L2, A, X, Y e Menu: a pantalla de controis do xogo ensina os do mando que uses. Os gatillos son analóxicos. Con varios mandos manda o último que toques, e se se desconecta o que usas, o xogo ponse en pausa.

Se o navegador non recoñece o mando, o xogo ofrece configuralo: pídeche un a un os controis, ensina no debuxo a peza que toca e a mazorca énchese co que premes. Podes omitir, repetir ou cancelar, e volver facelo desde os axustes. Mentres non o configures, ese mando non move nada.

#### Steam Deck

1. Engade o navegador a Steam como xogo alleo e escolle un deseño de mando de tipo «Gamepad», por exemplo «Gamepad with Mouse Trackpad».
2. Se Chrome ou Edge veñen de Flatpak e non ven o mando, dálles permiso para ler `/run/udev` nun terminal do modo escritorio e reinicia o navegador (en Edge, `com.microsoft.Edge`):

```sh
flatpak --user override --filesystem=/run/udev:ro com.google.Chrome
```

3. Os catro botóns traseiros asígnanse en Steam, no deseño do mando: ponlles, por exemplo, o derrape e o turbo.

Mantén activado Steam Input: sen el, o normal é que o navegador non reciba nada dos controis. Se o navegador ve o mando pero non o recoñece, sae o asistente. Fontes: [permiso en Chrome](https://www.gamingonlinux.com/2022/03/chrome-on-steam-deck-now-supports-the-deck-controller-with-geforce-now-working/page=1/), [permiso en Edge](https://support.microsoft.com/en-us/topic/xbox-cloud-gaming-in-microsoft-edge-with-steam-deck-43dd011b-0ce8-4810-8302-965be6d53296), [botóns traseiros](https://www.steamdeck.com/en/tech).

#### Mandos en pantalla

En Axustes, tamén desde a pausa:

- **Dirección**: frechas ou panca. A panca aparece onde pousas o polgar e xira máis ou menos segundo canto a inclines.
- **Acelerador**: automático ou gas e freo. Desde o gas podes esvarar o dedo ao derrape ou ao turbo sen deixar de acelerar.
- **Mostrar**: automático (só cando tocas a pantalla), sempre ou nunca. O botón de pausa queda sempre.
- **Pantalla**: automática ou apaisada. En apaisada o xogo tenta poñer o móbil deitado a pantalla completa; se non pode, debúxase xirado.

Nos axustes tamén hai idioma, volume, calidade gráfica, cámara fixa e movemento reducido. Os axustes, os mandos e as mellores marcas gárdanse no navegador.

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

A portada e a icona debúxaas o propio xogo: con `npm run dev`, abre `/tools/cover/` e descarga as imaxes en `public/cover.png` e `public/icon.png`.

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
| Acelerar | ↑ o W | RT | El coche acelera solo, o Gas |
| Frenar y marcha atrás | ↓ o S | LT | Freno |
| Girar | ← → o A D | Palanca izquierda o cruceta | ◀ ▶ o palanca |
| Derrapar | Espacio | A o RB | Derrape |
| Turbo | Mayús o X | X o LB | Turbo |
| Volver a la pista | R | Y | ↺ |
| Pausa | Esc o P | Start | II |

#### Mandos

Los nombres de la tabla son los de un mando de Xbox. En uno de PlayStation son R2, L2, cruz, cuadrado, triángulo y Options, y en la Steam Deck R2, L2, A, X, Y y Menu: la pantalla de controles del juego enseña los del mando que uses. Los gatillos son analógicos. Con varios mandos manda el último que toques, y si se desconecta el que usas, el juego se pausa.

Si el navegador no reconoce el mando, el juego ofrece configurarlo: te pide uno a uno los controles, enseña en el dibujo la pieza que toca y la mazorca se llena con lo que pulsas. Puedes omitir, repetir o cancelar, y volver a hacerlo desde los ajustes. Mientras no lo configures, ese mando no mueve nada.

#### Steam Deck

1. Añade el navegador a Steam como juego ajeno y elige un diseño de mando de tipo «Gamepad», por ejemplo «Gamepad with Mouse Trackpad».
2. Si Chrome o Edge vienen de Flatpak y no ven el mando, dales permiso para leer `/run/udev` en un terminal del modo escritorio y reinicia el navegador (en Edge, `com.microsoft.Edge`):

```sh
flatpak --user override --filesystem=/run/udev:ro com.google.Chrome
```

3. Los cuatro botones traseros se asignan en Steam, en el diseño del mando: ponles, por ejemplo, el derrape y el turbo.

Mantén activado Steam Input: sin él, lo normal es que el navegador no reciba nada de los controles. Si el navegador ve el mando pero no lo reconoce, sale el asistente. Fuentes: [permiso en Chrome](https://www.gamingonlinux.com/2022/03/chrome-on-steam-deck-now-supports-the-deck-controller-with-geforce-now-working/page=1/), [permiso en Edge](https://support.microsoft.com/en-us/topic/xbox-cloud-gaming-in-microsoft-edge-with-steam-deck-43dd011b-0ce8-4810-8302-965be6d53296), [botones traseros](https://www.steamdeck.com/en/tech).

#### Mandos en pantalla

En Ajustes, también desde la pausa:

- **Dirección**: flechas o palanca. La palanca aparece donde apoyas el pulgar y gira más o menos según cuánto la inclines.
- **Acelerador**: automático o gas y freno. Desde el gas puedes deslizar el dedo al derrape o al turbo sin dejar de acelerar.
- **Mostrar**: automático (solo cuando tocas la pantalla), siempre o nunca. El botón de pausa se queda siempre.
- **Pantalla**: automática o apaisada. En apaisada el juego intenta poner el móvil tumbado a pantalla completa; si no puede, se dibuja girado.

En los ajustes también hay idioma, volumen, calidad gráfica, cámara fija y movimiento reducido. Los ajustes, los mandos y las mejores marcas se guardan en el navegador.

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

La portada y el icono los dibuja el propio juego: con `npm run dev`, abre `/tools/cover/` y descarga las imágenes en `public/cover.png` y `public/icon.png`.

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
| Accelerate | ↑ or W | RT | The car accelerates by itself, or Gas |
| Brake and reverse | ↓ or S | LT | Brake |
| Steer | ← → or A D | Left stick or d-pad | ◀ ▶ or stick |
| Drift | Space | A or RB | Drift |
| Turbo | Shift or X | X or LB | Turbo |
| Back to the track | R | Y | ↺ |
| Pause | Esc or P | Start | II |

#### Gamepads

The table uses the names of an Xbox controller. On a PlayStation one they are R2, L2, cross, square, triangle and Options, and on the Steam Deck R2, L2, A, X, Y and Menu: the controls screen shows those of the gamepad you are using. Triggers are analogue. With several gamepads the last one you touch is in charge, and unplugging the one in use pauses the game.

If the browser does not recognise the gamepad, the game offers to set it up: it asks for the controls one by one, shows the part to press on a drawing and fills the corn cob with what you press. You can skip, redo or cancel, and do it again from the settings. Until you set it up, that gamepad moves nothing.

#### Steam Deck

1. Add the browser to Steam as a non-Steam game and choose a "Gamepad" controller layout, such as "Gamepad with Mouse Trackpad".
2. If Chrome or Edge come from Flatpak and cannot see the controls, let them read `/run/udev` from a terminal in desktop mode and restart the browser (for Edge, `com.microsoft.Edge`):

```sh
flatpak --user override --filesystem=/run/udev:ro com.google.Chrome
```

3. The four back buttons are assigned in Steam, in the controller layout: give them drift and turbo, for example.

Keep Steam Input on: without it, the browser usually receives nothing from the controls. If the browser sees the gamepad but does not recognise it, the set-up appears. Sources: [permission in Chrome](https://www.gamingonlinux.com/2022/03/chrome-on-steam-deck-now-supports-the-deck-controller-with-geforce-now-working/page=1/), [permission in Edge](https://support.microsoft.com/en-us/topic/xbox-cloud-gaming-in-microsoft-edge-with-steam-deck-43dd011b-0ce8-4810-8302-965be6d53296), [back buttons](https://www.steamdeck.com/en/tech).

#### On-screen controls

In Settings, also from the pause screen:

- **Steering**: arrows or a stick. The stick appears where your thumb rests and steers more or less depending on how far you lean it.
- **Accelerator**: automatic, or gas and brake. You can slide from gas to drift or turbo and keep accelerating.
- **Show**: automatic (only when you touch the screen), always or never. The pause button always stays.
- **Screen**: automatic or landscape. In landscape the game tries to lay the phone's screen down in full screen; if it cannot, it draws itself turned.

Settings also cover language, volume, graphics quality, fixed camera and reduced motion. Settings, gamepads and best times are kept in the browser.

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

The game draws its own cover and icon: with `npm run dev`, open `/tools/cover/` and save the images as `public/cover.png` and `public/icon.png`.

## Licenza · Licencia · License

[MIT](LICENSE)
