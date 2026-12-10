// copy.mjs holds every text of the landing page, in English and in Spanish.
// English is the base: build.mjs writes it into index.html. lang.js swaps the texts when the reader picks Spanish.
// Both languages hold the same keys. test/copy.test.mjs fails when a key is missing or empty in one language.
// The names of the games (Hexa Lines, Hexa Fit, Hexa Sort, Hexa Merge) and of their worlds stay as the app writes them.

export const COPY = {
  en: {
    'meta.title': 'HexaBlock Suite: four hex puzzle games on one generic engine',
    'meta.description': 'HexaBlock Suite: four hex puzzle games on one generic engine. An Expo app and a NestJS API, with their docs and a map of every class.',
    'bar.home': 'HexaBlock, back to the top',
    'bar.nav': 'Sections',
    'bar.games': 'Games',
    'bar.screens': 'Screens',
    'bar.built': 'Architecture',
    'bar.docs': 'Docs',
    'bar.classes': 'Classes',
    'lang.label': 'Language',
    'cta.docs': 'Read the docs',
    'cta.classes': 'Explore the classes',

    'hero.tagline': 'Four hex puzzle games on one generic engine.',
    'hero.text': 'A mobile app in Expo, with a web build, and a REST API in NestJS. Both follow Clean Architecture.',
    'hero.alt': 'The home screen of the app on a phone: the HexaBlock logo, the four world stones, the board figure picker and the play button',

    'walk.title': 'One engine, four games',
    'walk.lede': 'The engine never knows which game it runs. Each game gives it a cell, a move, a state, rules and scoring.',
    'walk.lines': 'Place a piece from a tray of three. Full lines clear on all three axes, and clears in a row add a combo.',
    'walk.fit': 'Place, remove or rotate pieces until they cover the figure. Each level awards stars, and every move can be undone and redone.',
    'walk.sort': 'Drop a stack from the tray on an empty cell. Tiles of one color move from stack to stack in a cascade.',
    'walk.merge': 'Slide every tile in one of six directions. Two equal tiles that collide merge into one.',
    'walk.lines.alt': 'Hexa Lines on a phone: the hexagon board and the score panel',
    'walk.fit.alt': 'Hexa Fit on a phone: the figure to cover, the moves counter and the piece tray',
    'walk.sort.alt': 'Hexa Sort on a phone: the board, the goals counter and the tray of stacks',
    'walk.merge.alt': 'Hexa Merge on a phone: the stone board with two numbered tiles',
    'walk.path': 'Jump to a world',

    'screens.title': 'Phone and web',
    'screens.text': 'The app is one Expo codebase. These screens come from its web build, at a desktop size of 1280 by 800.',
    'screens.end': 'The app docs hold every screen, at phone size too.',
    'screens.map': 'World map',
    'screens.map.caption': 'The world of each game on the figure of the board.',
    'screens.achievements': 'Achievements',
    'screens.achievements.caption': 'Each achievement, in progress or completed.',
    'screens.alt': '{title} screen of the web build at a desktop size',

    'built.title': 'How it is built',
    'built.text': 'Both repositories share one design, in which every source dependency points toward the domain.',
    'built.app': 'The app',
    'built.app.layers': 'Four Clean Architecture layers. The engine lives in the domain and knows no game and no UI framework.',
    'built.app.variants': 'Each game is a variant of the engine, wired by its own Abstract Factory.',
    'built.app.patterns': 'Patterns: Strategy, State, Command, Observer, Iterator, Prototype, Composite, Builder, Template Method and Decorator.',
    'built.app.aspects': 'Aspects: logging and the session check wrap one generic use case as decorators.',
    'built.api': 'The API',
    'built.api.rest': 'Accounts, progress, leaderboards and level definitions over REST, with an OpenAPI document.',
    'built.api.layers': 'The same four layers, with the ports in the application layer.',
    'built.api.patterns': 'Patterns: Strategy, Factory Method and Decorator.',
    'built.api.aspects': 'Aspects: logging and authorization wrap each use case, without a framework interceptor.',
    'built.engine.alt': 'One generic engine at the center, with Hexa Lines, Hexa Fit, Hexa Sort and Hexa Merge on the cells around it',
    'built.note': 'Both READMEs walk through SOLID, the design patterns and the aspects, with a class diagram for each view.',

    'close.title': 'Read how it is built',
    'close.text': 'The docs of both repositories, and a map of every class with its layer and its links.',
    'foot.app': 'hexablock-app on GitHub (private)',
    'foot.api': 'hexablock-api on GitHub (private)',
    'foot.note': 'Both repositories are private: GitHub shows them only to members of the team. The screens come from the web build of hexablock-app.',
  },
  es: {
    'meta.title': 'HexaBlock Suite: cuatro juegos de rompecabezas hexagonales sobre un mismo motor genérico',
    'meta.description': 'HexaBlock Suite: cuatro juegos de rompecabezas hexagonales sobre un mismo motor genérico. Una app en Expo y una API en NestJS, con su documentación y un mapa de todas las clases.',
    'bar.home': 'HexaBlock, volver al inicio',
    'bar.nav': 'Secciones',
    'bar.games': 'Juegos',
    'bar.screens': 'Pantallas',
    'bar.built': 'Arquitectura',
    'bar.docs': 'Documentación',
    'bar.classes': 'Clases',
    'lang.label': 'Idioma',
    'cta.docs': 'Leer la documentación',
    'cta.classes': 'Explorar las clases',

    'hero.tagline': 'Cuatro juegos de rompecabezas hexagonales sobre un mismo motor genérico.',
    'hero.text': 'Una app móvil en Expo, con versión web, y una API REST en NestJS. Las dos siguen Clean Architecture.',
    'hero.alt': 'La pantalla de inicio de la app en un teléfono: el logo de HexaBlock, las cuatro piedras de los mundos, el selector de figura del tablero y el botón de jugar',

    'walk.title': 'Un motor, cuatro juegos',
    'walk.lede': 'El motor nunca sabe qué juego ejecuta. Cada juego le da su celda, su movimiento, su estado, sus reglas y su puntuación.',
    'walk.lines': 'Coloca una pieza de una bandeja de tres. Las líneas completas se borran en los tres ejes, y varias seguidas suman un combo.',
    'walk.fit': 'Coloca, quita o gira piezas hasta cubrir la figura. Cada nivel da estrellas, y cualquier jugada se puede deshacer y rehacer.',
    'walk.sort': 'Deja una pila de la bandeja en una celda vacía. Las fichas del mismo color pasan de una pila a otra en cascada.',
    'walk.merge': 'Desliza todas las fichas en una de seis direcciones. Dos fichas iguales que chocan se funden en una.',
    'walk.lines.alt': 'Hexa Lines en un teléfono: el tablero de hexágonos y el panel de puntos',
    'walk.fit.alt': 'Hexa Fit en un teléfono: la figura que hay que cubrir, el contador de jugadas y la bandeja de piezas',
    'walk.sort.alt': 'Hexa Sort en un teléfono: el tablero, el contador de objetivos y la bandeja de pilas',
    'walk.merge.alt': 'Hexa Merge en un teléfono: el tablero de piedra con dos fichas numeradas',
    'walk.path': 'Ir a un mundo',

    'screens.title': 'Teléfono y web',
    'screens.text': 'La app tiene un solo código en Expo. Estas pantallas salen de su versión web, a 1280 por 800, el tamaño de un escritorio.',
    'screens.end': 'La documentación de la app muestra todas las pantallas, también en tamaño de teléfono.',
    'screens.map': 'Mapa de mundos',
    'screens.map.caption': 'El mundo de cada juego sobre la figura del tablero.',
    'screens.achievements': 'Logros',
    'screens.achievements.caption': 'Cada logro, en curso o completado.',
    'screens.alt': 'Pantalla {title} de la versión web, en tamaño de escritorio',

    'built.title': 'Cómo está construido',
    'built.text': 'Los dos repositorios comparten un diseño en el que cada dependencia del código apunta hacia el dominio.',
    'built.app': 'La app',
    'built.app.layers': 'Cuatro capas de Clean Architecture. El motor vive en el dominio y no conoce ningún juego ni ningún framework de interfaz.',
    'built.app.variants': 'Cada juego es una variante del motor, armada por su propia Abstract Factory.',
    'built.app.patterns': 'Patrones: Strategy, State, Command, Observer, Iterator, Prototype, Composite, Builder, Template Method y Decorator.',
    'built.app.aspects': 'Aspectos: el logging y la verificación de sesión envuelven un caso de uso genérico como decoradores.',
    'built.api': 'La API',
    'built.api.rest': 'Cuentas, progreso, clasificaciones y definiciones de niveles por REST, con un documento OpenAPI.',
    'built.api.layers': 'Las mismas cuatro capas, con los puertos en la capa de aplicación.',
    'built.api.patterns': 'Patrones: Strategy, Factory Method y Decorator.',
    'built.api.aspects': 'Aspectos: el logging y la autorización envuelven cada caso de uso, sin interceptores del framework.',
    'built.engine.alt': 'Un motor genérico en el centro, con Hexa Lines, Hexa Fit, Hexa Sort y Hexa Merge en las celdas de alrededor',
    'built.note': 'Los README de los dos repositorios explican SOLID, los patrones de diseño y los aspectos, con un diagrama de clases para cada vista.',

    'close.title': 'Lee cómo está construido',
    'close.text': 'La documentación de los dos repositorios y un mapa de todas las clases, con su capa y sus relaciones.',
    'foot.app': 'hexablock-app en GitHub (privado)',
    'foot.api': 'hexablock-api en GitHub (privado)',
    'foot.note': 'Los dos repositorios son privados: GitHub solo los muestra a los miembros del equipo. Las pantallas salen de la versión web de hexablock-app.',
  },
};

// copyGaps gives one line for each key that a language misses and for each empty text. It gives an empty list when the copy is whole.
export function copyGaps(copy) {
  const keys = [...new Set(Object.values(copy).flatMap((t) => Object.keys(t)))].sort();
  const gaps = [];
  for (const [lang, texts] of Object.entries(copy)) {
    for (const key of keys) {
      if (!(key in texts)) gaps.push(`${lang} misses ${key}`);
      else if (typeof texts[key] !== 'string' || !texts[key].trim()) gaps.push(`${lang} has an empty ${key}`);
    }
  }
  return gaps;
}
