# Poké Arena

Combates Pokémon en el navegador: cualquier Pokémon y configuración, entrenadores, escenarios, combates aleatorios, individual o por parejas, contra la máquina, en el mismo equipo, con el móvil como mando o a distancia.

**Jugar:** https://poke-arena-battles.vercel.app

## Desarrollo

```sh
npm install
npm run prebuild   # genera src/generated y descarga los sprites de espaldas
npm run dev        # http://localhost:5173  (npm run lan para otros dispositivos de la red)
npm test
npm run build
```

En local, los dispositivos se conectan por un relé propio; en la web publicada, por WebRTC (PeerJS).

## Créditos y licencia

Proyecto de fans sin relación con Nintendo, Game Freak ni The Pokémon Company. Pokémon y sus imágenes son de sus propietarios; las imágenes no forman parte de este repositorio.

- Motor: [@pkmn/sim](https://github.com/pkmn/ps) (Pokémon Showdown, MIT).
- Animaciones: Pokémon Showdown (MIT y CC0), en `vendor/showdown/`.
- Sprites de espaldas: decompilaciones de [pret](https://github.com/pret), descargados al compilar.

El código propio se publica con licencia MIT.

☕ [Invítame a un café](https://ko-fi.com/marabunta) · Hecho por [Marabunta Labs](https://marabunta-labs.vercel.app)
