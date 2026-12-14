<img src="assets/banner-light.svg" alt="HexaBlock Suite: four hex puzzle games on one generic engine" width="100%">

HexaBlock Suite is one mobile app with four puzzle games on hexagonal boards, and the REST API behind it. The four games run on one generic engine, and each game adds only its own rules.

**[Download the APK](https://github.com/Hexablock-Suite/hexablock-app/releases/tag/v1.0.0)** · **[API docs (Swagger)](https://hexablock-api-qb26.onrender.com/docs)** · **[Documentation](https://hexablock-suite.github.io/.github/docs/)** · **[Class diagram explorer](https://hexablock-suite.github.io/.github/diagram/)**

## One engine, four games

<img src="assets/engine-light.svg" alt="The generic engine in the center cell, and the four games on the cells around it, each with what its cells hold" width="100%">

<table>
  <tr>
    <td width="72" align="center"><img src="assets/game-lines.svg" width="56" alt=""></td>
    <td><b>Hexa Lines</b><br>Place pieces from a tray. A full line on any of the three axes clears, and several lines at once make a combo.</td>
  </tr>
  <tr>
    <td width="72" align="center"><img src="assets/game-fit.svg" width="56" alt=""></td>
    <td><b>Hexa Fit</b><br>Place, rotate and remove pieces until they cover the figure of the level. Undo and redo have no limit.</td>
  </tr>
  <tr>
    <td width="72" align="center"><img src="assets/game-sort.svg" width="56" alt=""></td>
    <td><b>Hexa Sort</b><br>Place stacks of colored tiles. Same-color top tiles of neighbor stacks gather on the stack with the most of that color, and ten of one color clear the stack.</td>
  </tr>
  <tr>
    <td width="72" align="center"><img src="assets/game-merge.svg" width="56" alt=""></td>
    <td><b>Hexa Merge</b><br>Slide every tile in one of six directions. Two equal tiles that collide merge into one tile of double value.</td>
  </tr>
</table>

## Repositories

| Repository | What it holds | Stack |
| --- | --- | --- |
| [**hexablock-app**](https://github.com/Hexablock-Suite/hexablock-app)<br>[![CI](https://github.com/Hexablock-Suite/hexablock-app/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Hexablock-Suite/hexablock-app/actions/workflows/ci.yml) | The mobile client: the engine, the four games and the screens. | ![Expo](https://img.shields.io/badge/Expo-7E5649?style=flat-square&logo=expo&logoColor=white) ![React Native](https://img.shields.io/badge/React%20Native-7E5649?style=flat-square&logo=react&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-7E5649?style=flat-square&logo=typescript&logoColor=white) |
| [**hexablock-api**](https://github.com/Hexablock-Suite/hexablock-api)<br>[![CI](https://github.com/Hexablock-Suite/hexablock-api/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Hexablock-Suite/hexablock-api/actions/workflows/ci.yml) | The REST API: accounts, progress, leaderboards and level definitions. | ![NestJS](https://img.shields.io/badge/NestJS-7E5649?style=flat-square&logo=nestjs&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-7E5649?style=flat-square&logo=postgresql&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-7E5649?style=flat-square&logo=typescript&logoColor=white) |

Both use the MIT License.

## Where to read

| To learn | Read |
| --- | --- |
| How the engine serves four games | [Generic Engine](https://github.com/Hexablock-Suite/hexablock-app#generic-engine) |
| Which patterns the code uses, and why | [Design Patterns](https://github.com/Hexablock-Suite/hexablock-app#design-patterns) |
| How a fifth game enters | [EXTENSIBILITY.md](https://github.com/Hexablock-Suite/hexablock-app/blob/main/docs/EXTENSIBILITY.md) |
| How the layers depend on each other | [App layers](https://github.com/Hexablock-Suite/hexablock-app/blob/main/docs/architecture/layers.md), [API layers](https://github.com/Hexablock-Suite/hexablock-api/blob/main/docs/architecture/layers.md) |
| How the team used AI | `AI_USAGE.md` in the [app](https://github.com/Hexablock-Suite/hexablock-app/blob/main/AI_USAGE.md) and the [API](https://github.com/Hexablock-Suite/hexablock-api/blob/main/AI_USAGE.md) |
