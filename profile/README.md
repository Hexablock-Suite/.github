<img src="assets/banner-light.svg" alt="HexaBlock Suite: four hex puzzle games on one generic engine" width="100%">

HexaBlock Suite is one mobile app with four puzzle games on hexagonal boards, and the REST API behind it. The four games run on one generic engine, and each game adds only its own rules.

**[Download the APK](https://github.com/Hexablock-Suite/hexablock-app/releases/tag/v1.0.0)** · **[API docs (Swagger)](https://hexablock-api-qb26.onrender.com/docs)** · **[Documentation](https://hexablock-suite.github.io/.github/docs/)** · **[Class diagram explorer](https://hexablock-suite.github.io/.github/diagram/)**

## One engine, four games

<img src="assets/engine-light.svg" alt="The generic engine in the center cell, and the four games on the cells around it, each with what its cells hold" width="100%">

<table>
  <tr>
    <td align="center" valign="top" width="25%"><img src="https://raw.githubusercontent.com/Hexablock-Suite/hexablock-app/main/docs/web/screenshots/play-hexa-lines.png" width="180" alt="Hexa Lines in the middle of a game"><br><b>Hexa Lines</b><br>Place a piece, and a full line clears.</td>
    <td align="center" valign="top" width="25%"><img src="https://raw.githubusercontent.com/Hexablock-Suite/hexablock-app/main/docs/web/screenshots/play-hexa-fit.png" width="180" alt="Hexa Fit in the middle of a game"><br><b>Hexa Fit</b><br>Place, rotate and remove pieces until they cover the figure.</td>
    <td align="center" valign="top" width="25%"><img src="https://raw.githubusercontent.com/Hexablock-Suite/hexablock-app/main/docs/web/screenshots/play-hexa-sort.png" width="180" alt="Hexa Sort in the middle of a game"><br><b>Hexa Sort</b><br>Place a stack, and tiles of one color gather in one stack.</td>
    <td align="center" valign="top" width="25%"><img src="https://raw.githubusercontent.com/Hexablock-Suite/hexablock-app/main/docs/web/screenshots/play-hexa-merge.png" width="180" alt="Hexa Merge in the middle of a game"><br><b>Hexa Merge</b><br>Slide the tiles, and two equal tiles become one.</td>
  </tr>
</table>

## Repositories

| Repository | What it holds | Stack |
| --- | --- | --- |
| [**hexablock-app**](https://github.com/Hexablock-Suite/hexablock-app)<br>[![CI](https://github.com/Hexablock-Suite/hexablock-app/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Hexablock-Suite/hexablock-app/actions/workflows/ci.yml) | The mobile client: the engine, the four games and the screens. | ![Expo](https://img.shields.io/badge/Expo-7E5649?style=flat-square&logo=expo&logoColor=white) ![React Native](https://img.shields.io/badge/React%20Native-7E5649?style=flat-square&logo=react&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-7E5649?style=flat-square&logo=typescript&logoColor=white) |
| [**hexablock-api**](https://github.com/Hexablock-Suite/hexablock-api)<br>[![CI](https://github.com/Hexablock-Suite/hexablock-api/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Hexablock-Suite/hexablock-api/actions/workflows/ci.yml) | The REST API: accounts, progress, leaderboards and level definitions. | ![NestJS](https://img.shields.io/badge/NestJS-7E5649?style=flat-square&logo=nestjs&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-7E5649?style=flat-square&logo=postgresql&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-7E5649?style=flat-square&logo=typescript&logoColor=white) |

Both use the MIT License.

## Find your way

| Question | Answer |
| --- | --- |
| How does one engine run four games? | [Generic Engine](https://github.com/Hexablock-Suite/hexablock-app#generic-engine) |
| Which patterns does the code use, and why? | [Design Patterns](https://github.com/Hexablock-Suite/hexablock-app#design-patterns) |
| Which endpoints does the API have? | [Endpoints](https://github.com/Hexablock-Suite/hexablock-api#endpoints) |
| How does a fifth game enter? | [EXTENSIBILITY.md](https://github.com/Hexablock-Suite/hexablock-app/blob/main/docs/EXTENSIBILITY.md) |
| How do the layers depend on each other? | [App layers](https://github.com/Hexablock-Suite/hexablock-app/blob/main/docs/architecture/layers.md), [API layers](https://github.com/Hexablock-Suite/hexablock-api/blob/main/docs/architecture/layers.md) |
| How did the team use AI? | `AI_USAGE.md` in the [app](https://github.com/Hexablock-Suite/hexablock-app/blob/main/AI_USAGE.md) and the [API](https://github.com/Hexablock-Suite/hexablock-api/blob/main/AI_USAGE.md) |
