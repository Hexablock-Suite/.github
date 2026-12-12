# drawio-clases

This tool draws the class model of one HexaBlock repository as one draw.io file.
Page 1 shows every class, interface and type in four Clean layer bands.
Each next page shows one part of the model.
All pages come from one model, so they do not contradict each other.

[`MODEL.md`](MODEL.md) is the contract between the scripts.
It defines the model JSON: types, edges, layers and parts.
Change `MODEL.md` before you change the shape of the model.

The tool lives in `tools/drawio-clases/` of the organization repository `Hexablock-Suite/.github`.
Each HexaBlock repository keeps its own files in `docs/architecture/`:

| File | Content |
|---|---|
| `classes.drawio` | the diagram that `gen.mjs` writes |
| `classes.config.json` | the config of `merge.mjs`: folders and views to layers and parts, patterns, stereotypes, aggregates, confirmed marks |
| `classes.layout.json` | the layout file: the fixed order of groups and boxes (`MODEL.md`, «Layout file») |
| `scenarios.json` | the extensibility scenarios: what one kind of change adds, implements and edits (`MODEL.md`, «Scenario file») |

## Quick start

You need Node 24 and a clone of the target repository with its dependencies installed (`merge.mjs` loads its `typescript`).
The `src/` and `app/` of that clone must have no uncommitted change, because the model comes from `HEAD`.
`merge.mjs --working-tree` reads an uncommitted change too, for a check that runs before a commit. The `head` of that model ends with `-dirty`, so write no `classes.drawio` from it.
In the commands, `<repo>` is the root of that clone and `<out>` is a scratch directory outside it.

1. Clone this repository and go to the tool.

   ```sh
   git clone https://github.com/Hexablock-Suite/.github.git hexablock-github
   cd hexablock-github/tools/drawio-clases
   ```

2. Generate the diagram of one repository. Leave out `--layout` when the repository has no `classes.layout.json` yet.

   ```sh
   node merge.mjs <repo> <out>
   node gen.mjs <out>/<repo-name>.model.json <repo>/docs/architecture/classes.drawio --layout <repo>/docs/architecture/classes.layout.json
   ```

3. Open `classes.drawio` in draw.io. Drag the boxes inside their group, or drag whole groups inside their band, into the order you want.
   Save the file uncompressed: keep «Compressed» off in File > Properties.

4. Pin the order of your edit into the layout file.

   ```sh
   node pin.mjs <repo>/docs/architecture/classes.drawio <out>/<repo-name>.model.json <repo>/docs/architecture/classes.layout.json
   ```

5. Generate again, with the command of step 2. `gen.mjs` now keeps your order and draws clean lines.

6. Check the result. Exit 0 means no violation.

   ```sh
   node check.mjs <repo>/docs/architecture/classes.drawio <out>/<repo-name>.model.json
   ```

Commit `classes.drawio` and `classes.layout.json` together in the target repository.

### Which hand edits survive

| Survives the next generation | Does not survive |
|---|---|
| the order of the groups in a band | the pixel position of a box or a group |
| the order of the boxes in a group, read row by row, then left to right | the gaps and the row breaks: `gen.mjs` wraps the boxes into rows again |
| | the view frames: `gen.mjs` draws them again; the box order sets the frame order (see «Pages») |
| | the line routes and the label positions |
| | a box moved to another group: it stays in the group that the model gives it, after the pinned boxes, and `pin.mjs` prints a warning |
| | a change of text, style or size |

The layout keeps order only, because a fixed position breaks when a new class arrives, and the router cannot route around an enclosed box.

## Order

| Step | Script | Input | Output |
|---|---|---|---|
| 1 | `extract.mjs` | the `src/` and `app/` of the repository at `head` | code types and code edges |
| 2 | `views.mjs` | the class views of `docs/architecture/` | planned types, planned members and view edges |
| 3 | `merge.mjs` | the output of steps 1 and 2 | one model in the shape of `MODEL.md` |
| 4 | `gen.mjs` | the model and the optional layout file | one uncompressed multi-page `.drawio` file |
| 5 | `check.mjs` | the `.drawio` file and the model | the notation violations, exit 1 when there is one |
| 6 | `render.mjs` | the `.drawio` file | one PNG per page, for a visual look |
| - | `mermaid.mjs` | the model | one Markdown file per class view and per part, with Mermaid class diagrams (see «Text») |
| - | `d2.mjs` | the model | one D2 file per class view (see «D2») |
| - | `d2-site.mjs` | the D2 files of each repository | the D2 text and one SVG per class view, under `d2/` of the site (see «D2») |
| - | `pin.mjs` | a `.drawio` file that a person edited, and the model | the layout file |
| - | `scenarios.mjs` | the scenario file, the model and the repository | the scenario violations, exit 1 when there is one; else `<repo>.scenarios.json` |
| - | `page/export.mjs` | the built page site | one PNG per scenario: `<repo key>-<scenario id>.png` (see «Render») |

### What the generator reads

`extract.mjs` reads the `.ts` and `.tsx` files of `src/` and `app/`. Test files (`*.test.ts`, `*.spec.ts`) and declaration files (`*.d.ts`) stay out.

- A top-level class, interface, type alias or enum is a code type. A top-level `const` that holds an object literal is a code type of kind `const`.
- A function component is a code type of kind `component`. In `src/`, it is a function, or a `const` that holds a function, with a PascalCase name in a `.tsx` file, that the file exports with `export`, `export default Name;` or `export { Name }`. In `app/`, it is the default export of each route file, for example `export default function GameScreen()`.
  Its props are its attributes, also a prop in method syntax such as `onPick(at: Coord): void`. Its body and the default values of its props give its uses.
- A member uses a model type when its types, its `new` calls, its values or the inferred types of its local variables name that type.
- A use inside a top-level function of the same file counts for the member that names the function in a call, a JSX tag, or a reference to the function as a value, such as the shorthand property `{ helper }`. A `typeof` type query does not read the function.
- An object literal with a method is a receiver object, such as `{ receive(value) { … } }`. It uses the model types of its contextual type: the interface that it implements. This holds in the member, in a top-level function of the same file and in a top-level function of another file.
- A top-level function of another file of `src/` or `app/` gives only its receiver objects, and the receiver objects of the functions that it calls. `receiveProgressOf(progress)` of a helper file gives `PlayerProgressReceiver` to the member that calls it. The tool reads no other use of a function of another file: its parameter types, its return type, its `new` calls and its values give no use.
- A value use of a top-level `const` that holds a value and no function, in the same file or imported, uses the model types of the type of that value. `PASSWORD_LENGTH.contains(…)` with `PASSWORD_LENGTH = Range.of(…)` uses `Range` and `CharacterCount`. A `typeof` type query of the `const` gives no use.
- A union type alias lists its literals in the order of the source, also when a member is an alias of a literal union or `(typeof LIST)[number]` of an `as const` array, such as `type LevelProblem = ClientCode | 'invalid-seed'`. A union with a member that no literal resolves stays a plain type alias.
- A collection attribute has the multiplicity `0..*`, never a bare `*`. When a view draws the same line with `1..*`, the model takes `1..*`. A view never widens `0..1` or `1`.
- A type alias uses the types that it names. Its use line carries the label `uses`, the verb that the hand-drawn views write for a use with no attribute. A use line that a view draws with no text gets `uses` too. No use line has an empty label, except a line of a function component that no prop holds.
- A NestJS module wires its adapters through the `providers` of `@Module`, so the module uses each class that it provides. Its use line carries the label `provides`. In `hexablock-api`, `AppModule` gets one such line to each adapter, use case and aspect that its providers create, for example `{ provide: CLOCK, useClass: SystemClock }` and `useFactory: (…) => new LoggingAspect(new RegisterUseCase(…), …)`. A factory provides each class that it creates with `new`, also inside a top-level function of the same file, and the class that its return type names. An injection token, an interface and a type alias name no class: `DatabaseModule` provides only the token `DATABASE`, so it gets no line. Earlier the tool read no decorator, and `AppModule` had no outgoing line.
- `views.mjs` reads the class views. A box or a line that no code type or code use has becomes planned, unless the key `confirmed` of the config names it (see «Commands»).

`extract.mjs` also lists the calls of an operation, such as `request.username.read()`. A call draws no line. It only confirms a use line of a view: when a member calls an operation of the type and the code has no other use of it, the line is in the code and its label names the member.

A realization that a view draws to a type alias is in the code when the alias is one binding of an interface, such as `type ProtectedSync = SessionUseCase<Input>`, and the class realizes that interface with its own type parameters only, as `SessionAspect<TInput> implements SessionUseCase<TInput>` does. A union is no binding, and a class that binds a concrete type realizes no other binding.

A decorator holds the type that it wraps. A type argument of that type is no attribute of the decorator: for `inner: UseCase<Result<T>>`, only `UseCase` gets the line of `inner`, and the use of `Result` carries the operations that name it.

`merge.mjs` keeps a `const` or a `component` only when a view draws it. It places each code type by the folders of the config.
A declaration of `app/` that no folder holds is no code type: a view box of its name stays a planned type, as before the tool read `app/`, and its code lines stay out. Each one that is exported or that a view draws prints one `warning:` line. A route is exported. It does not fail the run.

## Commands

```sh
node merge.mjs <repo-root> <out-dir> [--config <config.json>] [--working-tree]
node merge.mjs --check <model.json>
node gen.mjs <model.json> <out.drawio> [--layout <layout.json>]
node pin.mjs <edited.drawio> <model.json> <layout.json>
node check.mjs <out.drawio> <model.json> [<config.json>]
node render.mjs <out.drawio> <png-dir>
node mermaid.mjs <model.json> <out-dir> [--check]
node d2.mjs <model.json> <out-dir> [--check]
node d2-site.mjs <site-dir> <d2-dir>...
sh install-d2.sh <dir>
node scenarios.mjs <scenarios.json> <model.json> <repo-root> <out-dir>
```

`merge.mjs` reads `<repo-root>/docs/architecture/classes.config.json` when no `--config` is given.
`check.mjs` reads `classes.config.json` next to the `.drawio` file when no config is given, for the stereotypes of `stereotypeFor`.
For a diagram at `docs/architecture/classes.drawio`, that is the same file that `merge.mjs` reads.
The map `stereotypes` of the config names the stereotype of a code class with operations. The merge report lists a name of `stereotypeFor` or `stereotypes` that matches no class of its kind under «Config stereotypes that do not apply».
The list `aggregates` of the config names each aggregate: `{ "root": "User", "title": "Aggregate · User", "members": ["PasswordHash"] }`. The tool does not compute the members. A name that is no type, a member outside the layer or the part of its root, and a type in two aggregates are violations, so `merge.mjs` exits 1.
The key `confirmed` of the config names the types and the lines that a view draws, that the code has and that the generator does not read (`MODEL.md`, «Confirmed marks»). Such a mark is in the code: a solid border, no word `planned`, and the group of the folder of its `file`.
A `file` that does not exist, an empty `reason`, a second entry for one mark and an entry that matches no planned mark of the views are violations, so `merge.mjs` exits 1. `planned-report-<repo>.md` lists the confirmed marks with their reasons.
`merge.mjs` prints one `warning:` line on stderr for each declaration of `app/` that no folder of the config holds and that is exported or that a view draws. A view box of its name stays a planned type, and the warning does not change the exit code.
`gen.mjs` prints one `warning:` line on stderr for each page, group or type of the layout file that the model does not have, and exits 0.
`pin.mjs` prints one `warning:` line on stderr for each box that sits outside its group, and exits 0.
`merge.mjs` lists the code classes with no operation, and their stereotypes, under «Types with no operation» in `planned-report-<repo>.md`. An interface with no operation keeps «interface» alone, so the list leaves it out.
The tools use Node built-ins only. The page builder in `page/` is the one exception (see «Page»). `d2-site.mjs` also runs the program `d2`, which `install-d2.sh` installs (see «D2»).
`gen.mjs` writes no timestamp and no random id, so the same model always gives the same bytes.

## Text

`mermaid.mjs` writes the model as Mermaid class diagrams in Markdown files. People and agents read them as text, and GitHub draws each diagram.

- `README.md` is the index. It explains the arrows, and the planned marks when the model has one.
- `view-<view id>.md` draws one class view: the types of the view, the ends of its lines and the lines that the view draws.
- `part-<part id>.md` draws each type of one part once, with its members. One diagram holds one group of page 1: an aggregate, a source folder or the planned types. The file names an aggregate only when the model has one. A line to a type of another diagram is in a list under the diagram.

A diagram draws at most 24 types with their members. A larger view draws names only. A larger group has more than one diagram.
A member keeps its text through the entity codes of Mermaid: `#lt;` draws `<`, `#123;` draws `{` and `#40;` draws `(`.
The text has no commit id and no line number. So only a change of the model changes a file, and the same model always gives the same bytes.

Each generated file starts with one comment line. The export removes a file with that line that the model no longer gives. It removes no other file.
`--check` writes nothing. It prints one `stale:` line for each file that differs, is missing or is extra, and ends with exit code 1.
A product repository keeps these files in `docs/architecture/classes/text/` and runs the check in its `verify`. Its script calls `merge.mjs --working-tree`, so the check also reads a change that no commit holds yet.

No test of this tool parses the output with Mermaid, because the tools use Node built-ins only. Before a change of `mermaid.mjs` reaches `main`, draw the output of both product models with the Mermaid library.

### D2

`d2.mjs` writes each class view as one D2 file. GitHub shows a D2 file as text and does not draw it. The program `d2` draws it.

- `README.md` is the index. It explains the containers, the rows and the lines, and the planned marks when the model has one.
- `view-<view id>.d2` draws one class view, with the members of each type. It names its layout engine, `elk`, so `d2 view-<view id>.d2 view-<view id>.svg` needs no option.

D2 has no file for a part. A type that no view draws is in the Mermaid part files only.
Each id and each text is in quotes, so D2 reads no keyword in a type with a name such as `label`. A backslash keeps a backslash, a double quote and a dollar sign.
D2 has no italic row, no underlined row and no open arrowhead. So «abstract» and «static» mark a member, and a use has the arrowhead that D2 names `arrow`.
D2 draws a `+` in front of a row with no visibility sign, such as a value of a union.
D2 reads no row of more than 518 bytes. An operation with a longer row shows `(…)` for its parameters.
The export and `--check` work as for `mermaid.mjs`, and the two scripts share that code in `textout.mjs`. Each output has its own folder: a product repository keeps the D2 files in `docs/architecture/classes/d2/`.

`d2-site.mjs` draws the D2 files of each repository into the site: `d2/<repository>/view-<view id>.svg`, the same name with `.d2`, and the index `d2/index.html`. So the site publishes the drawings at <https://hexablock-suite.github.io/.github/d2/>. A file that `d2` cannot draw stops the script with exit code 1, and the script then writes no index.
In the site workflow, a fault of the D2 step does not hold the page back: the page deploys with no `d2/` folder, and the job `d2-drawings` fails the run.
`install-d2.sh <dir>` downloads one release of `d2` for Linux amd64, checks its SHA-256 and prints the path of the program. The two workflows call it, so the release has one place. `D2_BIN` names the program for `d2-site.mjs` and for the test that draws the output. Without `D2_BIN`, `d2-site.mjs` runs `d2` from `PATH`.

## Pages

- Page 1, «All classes», has a band for each layer: layer 4 at the top, layer 1 at the bottom, so every dependency points down.
  Each band title gives the Clean name of its layer, then the name of its source folder: `LAYER 1 · ENTITIES / DOMAIN`, `LAYER 2 · USE CASES / APPLICATION`, `LAYER 3 · INTERFACE ADAPTERS / ADAPTERS` and `LAYER 4 · FRAMEWORKS AND DRIVERS / INFRASTRUCTURE`.
  A band groups its types by part, then by source folder. A planned type sits in the group «<part> · planned».
  A group is a soft fill with no border, and its label sits at the top left. Only an aggregate has a border.
- The root and the members of an aggregate of the config sit in one group of their own, first in their part, in place of their folder groups. Its border has long dark dashes, and its label is the `title` of the aggregate. A reference box stays in the reference group of its part.
  A box shows once on a page, so leave a value that two aggregates hold out of both lists, and name it in the titles.
- A group with 12 boxes or more is large. A large group, and a group alone in its band, takes the full width of the band.
- Inside a large group of class boxes, the boxes of one view sit in one frame. The frame title names the view, for example `view engine-1-turn`.
  Each type has one home view: the view of its `views` array that the most boxes of the group share. A tie goes to the first view name.
  A view that draws more than half of the boxes of the group is an overview, such as `overview-engine`. A type goes to it only when it has no other view.
  A type with no view sits in the frame `in no view`. A view that is home to one box only goes to the frame `other views`.
  A group with one frame only gets no frame. A group of reference boxes gets no frame.
  The frames follow the first box of each frame in the box order, and each frame keeps the box order. So the layout file also orders the frames.
  The frames of a group aim at one height and stand side by side, like columns. A frame is as wide as the area of its boxes needs.
  A frame is not a container: a box stays a child of its band.
- Page 2 and the next pages show one part each, in the order of `parts`.
  A part page shows the types of its part in full.
  It also shows each type of another part that one of its lines touches, as a stone reference box with the name only.
  The eyebrow of that box names the page that details the type, for example `PAGE 2 · ENGINE`.
  The reference box of a type with the stereotype `aspect` also shows `«aspect»` on its own line, between the eyebrow and the name. No other reference box shows a stereotype.
  The page draws every line between the types it shows.
- Each page has a legend. The legend lists only the line kinds and box kinds that the page draws.
  So a page with no planned mark has no row about planned marks, and a page with no aggregate has no row about aggregates.
  The row of a planned line and the row of a reference box name their color `stone`, the `stoneSide` tone of the app. They said `grey` before the look of the app came in.

## Layout and lines

- Inside a group, boxes that share a line sit near each other.
  Four sweeps sort each group by the mean position of the boxes that its boxes connect to.
  The bands and the groups keep their order.
- A layout file fixes the order of the groups of a band and the order of the boxes of a group (`MODEL.md`, «Layout file»).
  The fixed groups and boxes come first, in the order of the file. The others follow in the computed order.
- The gaps between boxes, groups and bands are gutters.
  Two neighbours in a row that share a labelled line get a gap wide enough for the label.
- A router walks an 8-pixel grid in the gutters and keeps 8 pixels away from every box.
  Each line leaves its source on one side and enters its target on one side, with a straight stub of 24 pixels for the arrowhead or the diamond.
  The router pays for length, bends and tracks that other lines already use, so parallel lines take distinct tracks.
- Each line stores its fixed exit and entry (`exitX`, `exitY`, `entryX`, `entryY`) and its waypoints (`<Array as="points">`) at every bend.
  draw.io follows the waypoints of an orthogonal edge, so it draws the path of the router.
- A member line, a literal or a type alias wider than 460 pixels wraps after `, `, `; `, `(`, `{ ` or `<`, or before ` | `.
  The next part starts with an indent. `<br class="wrap">` marks the soft break, and `check.mjs` reads the parts as one line.
- The use lines of a page live in the draw.io layer `use lines`, above the default layer. Hide them in Edit > Layers (Ctrl+Shift+L).
  The structure lines (`extends`, `implements`, `aggregation`, `composition`) stay in the default layer.
- Each label sits on a segment of its own line, or just beside it, clear of every box.
  A label that finds no clear place on one line wraps after each `, ` and before each ` · `.
  `gen.mjs` and `render.mjs` both ignore a touch of 1 pixel or less.
  `gen.mjs` measures the text width with the glyph table of the page and rounds it up, so its count is never lower than the count of `render.mjs`.
  `gen.mjs` prints how many labels touch a box or another label.

## Notation

| Element | Drawing |
|---|---|
| class box | stereotypes, name (italic when abstract), attributes `+ name: type`, operations `+ name(p: T): R` (italic when abstract) |
| type parameters | a small dashed box at the top right of the class, with bounds and defaults |
| union, enum | `«enumeration»` and one literal per line; a union takes the word from the model (`merge.mjs`) |
| type alias | no kind word: the box shows its stereotypes from the model, if any, its name and `= <aliased type>` or its attributes |
| component | `«component»` from the model, its name and its props as attributes |
| planned type | dashed border, `«planned»` and its `«Sprint N»` |
| planned member | its `«Sprint N»`, or `«planned»`, before the member |
| planned class with no operation | one italic line, `members not designed yet`, in the operation compartment; the tool does not invent members |
| code class with no operation | the stereotype `«dataType»`: a type that only carries data; the `stereotypeFor` map of the config can name another one, such as `«module»` for a Nest module. A box `«module»` with operations is a file of functions, and the legend says so |
| code interface with no operation | `«interface»` alone, never `«dataType»` on top |
| code class with operations | the stereotypes from its view boxes; the `stereotypes` map of the config can add one, such as `«value object»` for a class that no view draws. `check.mjs` does not read this map, because a `stereotypeFor` mark says why a class has no operation (rule (i)) |
| long member | wraps into parts; each next part starts with an indent |
| use | thin (1 px) solid line in a light ink, open arrowhead at the class it needs, label from the model in 10 px; layer `use lines`. A label that ends in a multiplicity, such as `figure 1..*`, sits near the far end, as the label of a diamond does, but clear of the arrowhead. A label that is only a verb or an operation, such as `uses` or `execute()`, sits near the middle |
| implements | dashed line, hollow triangle, 2 px |
| extends | solid line, hollow triangle, 2 px |
| aggregation, composition | hollow or filled diamond at the holder, attribute and multiplicity near the far end, 2 px; a Decorator aggregation carries the role and the multiplicity instead, for example `decorate 1` |
| planned line | the style and width of its kind in the stone tone `stoneSide`, and the word `planned` in the label; legend row `stone` |
| group | soft fill of the layer with no border, label at the top left (see «Colors») |
| reference box | gray face and solid gray border, the eyebrow and the name |
| aggregate frame | the group of one aggregate: dark border of 2 px with long dashes, the title of the config at the top left; legend row `aggregate` |
| view frame | rounded panel in a soft fill of the layer with no border, title `view <name>` |

Every line goes from class cell to class cell. Dashed lines stay reserved for implements.
A dashed rectangle is a type parameter box, a planned type or the frame of an aggregate, and nothing else.
The light ink of a use line is darker than the stone tone of a planned line.

## Look

The look of the app governs the page, the `.drawio` file and the PNG files (Hexablock-Suite/.github#28).
Its source is `src/infrastructure/ui/theme.ts` of hexablock-app: the face and every color come from that file, except the colors of the four layers (section «Colors»).

### Tokens

`theme-tokens.json` is a plain copy of every color literal of `theme.ts` at hexablock-app commit `4b4ad8b0`: the palette, the piece colors, the four world tones, the shadows and the faces of the Merge tiles.
`test/theme.test.mjs` reads the style files of the tool and fails when one holds a color literal that is not a token: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, or `rgb()` and `rgba()` with numbers.
Upper and lower case, and the short and the long form, count as one color. `color-mix()` of tokens is allowed.
The style files are `page/src/*`, `page/build.mjs`, `page/export.mjs`, `page/layout.mjs`, `gen.mjs`, `render.mjs`, `check.mjs`, `d2.mjs` and `d2-site.mjs`.
Only `gen.mjs` and `page/src/page.css` can also hold the layer colors, because they define them. Another test pins each layer color in both files.
A test, a fixture and `views.mjs` are no style files: `views.mjs` reads the colors of the product views.

To take a new `theme.ts`:

1. Show it at the new commit: `git -C <hexablock-app> show <commit>:src/infrastructure/ui/theme.ts`.
2. Copy each color literal into its key of `theme-tokens.json`, and set `commit`.
3. Run `node --test test/theme.test.mjs`. A color that the tool uses and the app dropped fails the check.

### Colors

| Layer | Color | Border | Band fill |
|---|---|---|---|
| 1 Entities / Domain | yellow | `#B45309` | `#F9F4DC` |
| 2 Use cases / Application | purple | `#7E22CE` | `#EFE7F8` |
| 3 Interface adapters / Adapters | blue | `#1D4ED8` | `#E2EBF8` |
| 4 Frameworks and drivers / Infrastructure | dark blue | `#1E3A8A` | `#CFDCF3` |

The layer colors follow the convention of the course: the domain is yellow, the application is purple and the infrastructure is blue. Layers 3 and 4 are both infrastructure, so they take two tones of blue.
A folder frame and a view frame have no border, in the page and in the `.drawio` file. The step between two fills shows them:

| Layer | Folder | View frame |
|---|---|---|
| 1, 2 and 3 | the band with 10 % of the border color: darker than the band | the band with 70 % of white: lighter than the folder |
| 4 | the band with 50 % of white: lighter than the band | the band with 90 % of white: lighter than the folder |

The band of layer 4 is the darkest one, and a ghost line keeps 3:1 on a folder too. So a darker folder has no room there.
`softFills()` of `gen.mjs` and `--fg` and `--fv` of `page.css` hold the same mixes. A test keeps each step at 1.12:1 or more, so the frames read on a projector.
The layer colors are no tokens of `theme.ts`. They replaced the four world tones of the app on 2026-12-11 (Hexablock-Suite/.github#28).
A layer color draws no text. The text takes the ink `#2B2522` (10.9:1 or more on a band fill) on the panel `#F6F2EE` or on white.
Quiet text takes `inkMuted` `#6A5D57` (5.7:1 on the panel). On a band fill the page mixes it from the ink and the fill, 78 to 22, so it keeps 6:1 or more. On the label plate of a zone, which has the fill of a folder, the mix is 84 to 16 for the same floor.
The chosen class, the links and the marks of a scenario take `ribbonDeep` `#B03A24`, with white text on it (6:1).
The rules take `panelTan` and `stoneTop`. A planned line and a reference box take `stoneSide`; the reference box has the face and the ink of a locked tile of the app.
Ghost lines take `hill` `#5C7A93`: from 3.26:1 on the fill of layer 4 to 4.08:1 on the fill of layer 1. A test keeps them at 3:1 or more on each fill, the folders and the view frames included.

What the page fades keeps a floor, so the diagram still reads on a projector:

| What fades | Opacity |
|---|---|
| a box outside the choice, the highlight or the scenario | `.35` or more |
| a line outside the choice, the highlight or the scenario | `.2` or more |
| a structure line at the far zoom level | `.7` or more |

The fade of a line sits on its group and not on its path, so two fades never multiply.

The app has one light look, so the page has no dark set.

### Face

Every text is Young Serif, the one face of the app (SIL Open Font License):

- The page loads it from Google Fonts.
- Each cell of the `.drawio` file names it (`fontFamily=Young Serif`), with `fontSource` at Google Fonts, so draw.io loads it. Without network, draw.io takes an installed Young Serif or its fallback.
- `render.mjs` loads `fonts/YoungSerif-Regular.ttf`, a copy of the file of the app (`fonts/OFL.txt` gives its license), so a picture needs no network.
- `page/export.mjs` joins a sheet image in a helper tab that loads no page and so no web font. The export gives that tab the bytes of `fonts/YoungSerif-Regular.ttf`, so the layer headings of the sheet are Young Serif and not Georgia. A face that does not load there ends the export with an `error:` line and exit code 1.

The member lines use Young Serif too. The widest box of hexablock-api, `AuthorizationAspect`, read as well at the near zoom in Young Serif as in IBM Plex Mono, so the tool keeps no monospace fallback.
The face has one weight, so no text is bold: the page turns off the bold that a browser makes, and the `.drawio` file draws the names in regular.
The face has no italic. An abstract name keeps the UML italic as the oblique that the browser makes.
The default figures of the face rise and drop from the line, so the page and `render.mjs` ask for lining figures. A canvas and draw.io cannot ask for them, so the heading of a sheet image and draw.io show the default figures.

### Product views

`views.mjs` reads the zone fill and the muted ink of the class views of each product.
It knows the layer colors of the section «Colors» and the washes of the app look, because the product views still have the washes. It also accepts the muted ink of the earlier look. Remove each one when no product view has it.

## Cell data

`gen.mjs` wraps each box in a draw.io `<object>`. Its attributes show in draw.io under «Edit Data».
`check.mjs` and `render.mjs` read them.

| `role` | Cell | Other attributes |
|---|---|---|
| `class` | a full class box | `typeId`, `kind`, `status`, `layer` |
| `ref` | a reference box | `typeId`, `kind`, `status`, `layer` |
| `tparams` | the type parameter box, a child of its class | `typeId` |
| `band` | a layer band | `layer` |
| `group` | the fill and label of a group, or the border and label of an aggregate | `aggregate`, the root id, only on the group of an aggregate |
| `frame` | the frame of one view inside a large group | `view` |
| `legend`, `legend-line`, `legend-box` | the legend and its rows | `kind` on a row |

Page 1 has the id `all-classes`. A part page has the id `part-<part id>`.
The use layer of a page is the plain cell `<page id>~layer-use`, with the name `use lines`. Each use line has it as its parent.
The id of each cell comes from the page id and the type ids or the edge key.

## Checks

`check.mjs` prints one line for each violation.

| Check | Rule |
|---|---|
| (a) | The `source` and `target` of every edge are class or reference cells (rule 3). Each edge has one UML line kind in its style. |
| (b) | No aggregation or composition joins two layers (rule 9). |
| (c) | Page 1 shows every model type exactly once and in the band of its layer. It draws every model line, and no other line. |
| (d) | Each part page is a subset of page 1: the same boxes, and only lines that page 1 draws. It shows every line between the types it shows. A reference box names the page that details it. |
| (e) | Every operation shows parentheses, a type for each parameter and a return type. A constructor has no return type (rule 5). |
| (f) | The legend of each page lists exactly the line kinds and box kinds of that page (rule 13). |
| (g) | The XML parses. No cell id appears twice on one page, because draw.io expects one cell for each id inside one page. A part with planned types in two layers gives two planned groups with one cell id, so (g) fails on it. |
| (h) | Every line has a fixed exit, a fixed entry and waypoints, with no diagonal segment. No segment enters a class box, a reference box or a type parameter box, except the two boxes that the line joins. |
| (i) | A class or interface box with no operation says why. A planned box shows `members not designed yet`. A code class box shows `«dataType»` or a stereotype of the `stereotypeFor` map of the config. A code interface box shows `«interface»`, or `«port»` when it is a port. Any other class or interface with no operation is a violation. Types, unions, enums, consts and components are exempt. |

`fixtures/mini.model.json` is a small model with all four layers, three parts and every edge kind.
`fixtures/broken.drawio` breaks rule 3, rule 9 and check (h) on purpose: `check.mjs` must fail on it.
`fixtures/mini.expected.drawio` holds the bytes that `gen.mjs` writes for `fixtures/mini.model.json` with no layout file.
After a change of the look, write it again with `node gen.mjs fixtures/mini.model.json fixtures/mini.expected.drawio` and read its diff.

```sh
node check.mjs fixtures/broken.drawio fixtures/mini.model.json   # exit 1
node gen.mjs fixtures/mini.model.json /tmp/mini.drawio
node check.mjs /tmp/mini.drawio fixtures/mini.model.json         # exit 0
```

## Scenarios

A scenario says what a developer adds, implements and edits for one kind of change, and what stays the same.
Each repository can keep its scenarios in `docs/architecture/scenarios.json`. `MODEL.md`, «Scenario file», gives the shape of the file.
A scenario names existing code by type id, so it names only types that the model has.

`scenarios.mjs` checks the file against the model and the repository:

```sh
node scenarios.mjs <repo>/docs/architecture/scenarios.json <out>/<repo-name>.model.json <repo> <out>
```

It reads `<repo>/docs/architecture/classes.config.json`, as `merge.mjs` does.
It prints one line for each violation, then the count, and exits 1. Then it writes no file. A scenario fails when:

- `extensionPoints`, `unchanged`, `implements` or `extends` names a type id that the model does not have;
- an added box has the name of a type that the model has, or a `file` that no folder of `classes.config.json` holds;
- two added boxes of one scenario have the same name;
- a file of `edits` does not exist in the repository, or is outside it;
- an `unchanged` type is also an extension point, or sits in a file of `edits`;
- its `id` is not lowercase letters, digits and `-`, or another scenario of the file has the same `id`;
- a field has another shape than the field table of `MODEL.md` gives, for example a `kind` that «Type» does not list.

The file also fails when the `repo` of the config is not the `repo` of the model.
With no violation, the script writes `<out>/<repo-name>.scenarios.json`: the scenarios, and the `layer` and the `part` of each added box.
Each edited file there has its normalized repository-relative path, for example `src/x.ts` for `./src/x.ts`. The model gives the file of a type in the same form, so the page finds the types of an edited file.
The folders of the config give them, as they give the layer and the part of a code type in `merge.mjs`.
A file that is missing or is not JSON gives one `error:` line on stderr and exit 1. A wrong argument count gives the usage line and exit 2.

`fixtures/mini-repo/docs/architecture/scenarios.json` is a good scenario file for `fixtures/mini.model.json`. It sits where a product repository keeps its scenario file.
`fixtures/mini-repo/` is its repository root: the config and the two files that the scenarios edit. No type of the model sits in `src/main.ts`.
The other files of `fixtures/mini-repo/src/` are the receiver case of `extract.mjs`: `src/adapters/received.ts` holds helpers that give receiver objects to the domain, as in `hexablock-api`. A test of `test/merge.test.mjs` extracts the folder and checks the uses of `ProgressRowMapper` and `ProgressStore`.

```sh
node scenarios.mjs fixtures/mini-repo/docs/architecture/scenarios.json fixtures/mini.model.json fixtures/mini-repo /tmp/scenarios   # exit 0
```

## Tests

`node --test 'test/*.test.mjs'` in `tools/drawio-clases/` runs the tests of `test/`. They use Node built-ins only and need no install step.
Give the pattern: a plain `node --test` there also finds the tests of `page/`, and these need `npm ci` in `page/` first.
`node --test` in `tools/drawio-clases/page/` runs the tests of the page builder, after `npm ci` there.
The tests of `page/test/frames.test.mjs`, `page/test/zoom.test.mjs`, `page/test/sheet.test.mjs` and `page/test/glyphs.test.mjs` and the image tests of `page/test/export.test.mjs` drive a headless Chromium. They skip on a machine with no Chromium.
One test of `test/d2.test.mjs` draws the D2 output with the program `d2`. It runs when `D2_BIN` names the program, and skips on a machine with no `D2_BIN`.
The workflow `.github/workflows/drawio-clases.yml` runs them on each pull request and push that touches the tool. It installs `d2` first and sets `D2_BIN`.

## Render

`render.mjs` needs a local Chromium. It looks for `CHROME_BIN`, then for the Playwright browsers in `~/.cache/ms-playwright`, then for `chromium` or `google-chrome` on the `PATH`.
It does not use draw.io. It places the boxes and the HTML labels at their geometry, as draw.io does.
It draws each line through its fixed exit, its waypoints and its fixed entry, with its stroke width, and puts each label where draw.io puts it.
A line without waypoints gets a simple elbow, so draw.io can route that line on another path.
For each page it reports the labels larger than their box, the line labels on a box, the overlapping boxes and the lines that cross a box.
`RENDER_SCALE` sets the PNG scale. The default keeps each side under 12000 pixels.

### Scenario images

`page/export.mjs` writes one PNG of each scenario of a built page site (see «Page», «Build»).

```sh
cd tools/drawio-clases/page
node export.mjs <site> <images>
```

- It reads the repositories from the repository switch of `<site>/index.html`, and the scenarios of each one from `<site>/<repo>.scenarios.json`.
- It serves `<site>` on `127.0.0.1` at a free port, because `fetch` does not read `file://` addresses.
- It opens each scenario at its address `#<repo key>~<scenario id>` in a headless Chromium, through `page/cdp.mjs`, with a throwaway profile in the system temp directory. It finds the browser as `render.mjs` does.
- The image shows the scenario as the page shows it: the dimmed groups, the lit extension points, the added boxes with their `new` marks and the `edited` marks.
  It keeps the side panel with the scenario title and the edited files, and the open legend. It hides the tool bar, the zoom buttons and the legend lines about a choice or a highlight.
- The view fits the groups that the scenario touches: the groups of its extension points, its added boxes, its edited files and its unchanged types.
- The window starts at 1440 by 900 CSS pixels. When the fit zoom is under 0.5, the class names do not read, so the window grows, up to twice that size.
  A larger window is not safe: Chromium leaves areas of a window of 4320 by 2700 at scale 2 blank, and exits with no error (Hexablock-Suite/.github#18).
- When the fit zoom is still under 0.5 at twice the size, the page hides every class name (it shows names from the zoom 0.44), so one image of the whole map would show empty boxes (Hexablock-Suite/.github#12).
  The export then writes a sheet: for each group that the scenario names (an extension point, an added box or a box of an edited file), the page draws that group at the zoom 0.5 in a window that holds it, and the browser joins the pictures, layer 4 first, with the side panel and the open legend in one column on the right.
  Each picture is small, so Chromium paints it whole. The line of the image says `sheet of <n> groups` in place of the window size.
- It writes `<images>/<repo key>-<scenario id>.png` at scale 2: each side of the PNG has twice the pixels of the window.
  The repository key is the name of the repository without the `hexablock-` prefix, as in the page address: `app-fifth-variant.png` for the scenario `fifth-variant` of `hexablock-app`.
- It prints one line per image: the file, the scenario title and the window size.
- With no scenario in the site, it needs no browser. It writes nothing, prints `<site>: no scenario, no image written` and ends with exit code 0.
- A missing Chromium, or a page that does not show its scenario or throws an exception, gives one `error:` line, writes no image and ends with exit code 1.
- A picture that Chromium left blank (one plain color, or mostly white), and a name of a box of the scenario that is hidden or under 8 pixels high, give the same error and exit code 1.
- Two exports of the same site give the same picture, but not always the same bytes.
  - The browser draws in software (`--disable-gpu` in `page/cdp.mjs`). GPU raster gives other pixels than software raster, and a machine may or may not start it.
  - The page needs its web font (Young Serif, from Google Fonts). A font that does not load leaves the fallback font and other pixels, so the export waits for the fonts, starts the scenario again in a new browser up to 4 times when one fails, and then ends with `error: ... the web fonts did not load` and exit code 1. The export needs network access to Google Fonts, as the page does.
  - With the fonts loaded and software raster, Chromium drew the bold text (weight 600) of the web fonts of the earlier look a little heavier or lighter in a rare run. The page draws no bold now. In the runs of 2026-12-09 it happened about once in 30 to 60 runs, also with no failed request, so the export cannot prevent it. The two pictures then differ in about 0.04 percent of the pixels, by at most 60 of 255 in one channel, at the edge of that text, and the size, the layout and every name are the same. The test of the sheet allows that and nothing more.
- Every call to the browser has a deadline of 60 seconds, and so has the load of a page. A call that the browser never answers gives one `error:` line that names the call, and exit code 1.
  The export opens its helper tab first and brings the tab of the scenario to the front, because Chrome with windows (the Chrome of a hosted runner) draws no frame in a tab that stands behind another tab.
- In the workflow, a failed export stops the build before the deploy. The site then keeps its last good version, as with a model violation.

The workflow `class-diagram-site.yml` runs it after the build, into `<site>/scenarios/`.
So the site publishes each image at `https://hexablock-suite.github.io/.github/scenarios/<repo key>-<scenario id>.png`.

A product repository keeps the image of each of its scenarios in `docs/architecture/extensibility/scenarios/<id>.png`, the folder that its README embeds.
The editable source is `docs/architecture/scenarios.json` plus the code. After a change, make the image again from a clean clone of the product and commit it there:

```sh
cd tools/drawio-clases
node merge.mjs <repo> <out>
node scenarios.mjs <repo>/docs/architecture/scenarios.json <out>/<repo-name>.model.json <repo> <out>
cd page
npm ci --ignore-scripts
node build.mjs <out>/<repo-name>.model.json --out <site>
node export.mjs <site> <images>
cp <images>/<repo key>-<id>.png <repo>/docs/architecture/extensibility/scenarios/<id>.png
```

The fixture gives `mini-square-rules.png` and `mini-file-store.png`:

```sh
cd tools/drawio-clases
node scenarios.mjs fixtures/mini-repo/docs/architecture/scenarios.json fixtures/mini.model.json fixtures/mini-repo /tmp/models
cp fixtures/mini.model.json /tmp/models/
cd page
node build.mjs /tmp/models/mini.model.json --out /tmp/site
node export.mjs /tmp/site /tmp/images
```

## Page

The page is a clickable class diagram for the browser. It shows one repository at a time, and a switch in the tool bar loads the other one.
It reads only the model of `MODEL.md`, the model that `gen.mjs` draws. It never reads source code, so it never contradicts `classes.drawio`.
It has the four layer bands with layer 4 at the top, the folder frames, the view frames inside a large folder, the planned zones, two box densities and three zoom levels.
Each band label gives the Clean name of its layer, then the name of its source folder: `Layer 1 · Entities / Domain`, `Layer 2 · Use cases / Application`, `Layer 3 · Interface adapters / Adapters` and `Layer 4 · Frameworks and drivers / Infrastructure`.
The layer chip of the side panel and the layer tab of the highlight menu show the same names. The names live in `LAYER_NAMES` of `page/layout.mjs`, and the build gives them to the page.
A click on a class chooses it: its lines and its neighbors stay, each neighbor gets a `dependent` or `dependency` tab, and a side panel lists its members, its views and its relations.
The panel names a diamond by its kind and its label, for example `aggregation · decorate 1`.
The section «Use cases» comes first in the panel, with its count. It lists each box with the stereotype `use case` that reaches the chosen class, each with its shortest path.
The path starts at the chosen class, as plain text, and each next step is a button that chooses that class.
The page computes the list from `<repo>.model.json` (`page/src/use-cases.js`), so the model gains no field.
The walk first crosses the `implements` and `extends` edges of the chosen class, forward and as far as they go, because nobody uses an adapter directly.
In `hexablock-api`, `DrizzleProgressRepository` → `ProgressRepository` → `GetProgressUseCase` shows this.
Then the walk goes up to the types that depend on the one it stands on, through the `use`, `aggregation` and `composition` edges. It never crosses an `implements` or `extends` edge backwards, because that leads to a sibling adapter.
A use case ends the walk: the list names it, and the walk does not go up from it. A chosen use case says that it is one, and the list is empty.
A widely used class, such as `Result`, reaches almost every use case, and the list shows them all. The list goes by path length, then by name.
The search finds a class by name or stereotype, the highlight menu lights a stereotype, a view, a layer, a pattern or the flow of a use case, and a link such as `#app-GameEngine` opens one class.
The scenario selector shows one extensibility scenario on the model (see «Scenarios» below).
The pattern tab shows only when the edges of the model carry a `pattern`. A pattern lights its edges and the two ends of each edge.
The tab «Use case» lists each box with the stereotype `use case`, by name, with the count of the types its flow lights. It shows only when the model has a use case.
A use case lights its flow (`useCaseFlow` of `page/src/use-cases.js`). The flow has one of two sources, and the chip and the side panel name it.
- **Drawn view.** The use case has one or more views whose name starts with `flow-`. The flow has the use case and every type of those views, and the edges that those views draw. The chip says, for example, `Flow of ApplyMove · drawn view flow-1-apply-move`.
- **Computed.** The use case has no `flow-` view. The chip says `computed`, and a strict rule gives the flow:
  - Down: the walk starts at the use case and goes through the `use`, `aggregation` and `composition` edges, from the `from` end to the `to` end.
  - A layer 2 type is a port: the walk also takes the types that implement or extend it, and it goes on from them. It takes no implementations of a type in another layer.
  - The walk takes no implementations of an interface or a base class that the use case itself implements or extends, such as `UseCase`: those are the other use cases.
  - A layer 1 type lights, but the walk does not go on from it. Another use case lights, but the walk does not go on from it.
  - Up: the callers of the use case light, through the same edge kinds, and their callers, while the caller is in layer 3 or 4. The walk never takes another use case.
While a use case is lit and no class is chosen, the side panel shows the flow instead of the scenario.
It names the source, lists the views of the use case whose name starts with `seq-` (the order of the calls) or `flow-` (the classes of the flow), then the lit types by layer, from layer 4 to layer 1.
Each type is a button that chooses it. Clearing the choice shows the flow again, and clearing the highlight shows the scenario again or closes the panel.
An `aggregation` draws a hollow diamond at its `from` type, and a `composition` a filled one. The label sits near the other end.
The legend lists a line kind only when the loaded model has an edge of that kind.
It speaks of planned marks only when the model has one, and it says «root of the aggregate» only when the model has aggregates. Else the diamond of a composition is «at the whole».
The page draws no reference box: each type shows once, in its folder.
Each class with a file links to its line on GitHub, at the commit of the model. A confirmed type has no line, so its link opens the file.
«Focus» draws only the lit types, in rows, at a size that shows their members (see «Focus» below).

The builder lives in `page/`. It has its own `package.json`, so the scripts above keep zero dependencies.
Its one dependency is `elkjs`: ELK places the boxes inside each frame with a layered layout.
The builder packs the frames, the groups and the bands itself, and routes the structure and attribute lines on its own grid.

#### Tool bar and first visit

- On a desktop the tool bar is one row. Below 1280 px the facts line (the commit and the count of types) hides, so it is never cut. Its title gives the repository, the commit, the types and the relations.
- On a phone (720 px or less) the tool bar has three rows: the title and the repository switch, then the search, then the scenario selector, the two menus and the density. The search takes a whole row, because a reader finds a class with it first.
- The key `/` moves the focus to the search. The empty field shows that key, except on a touch screen.
- A search with no match names the text and suggests the most frequent stereotype of the model: `No class matches «Zzqx». Try part of a name, or a stereotype such as «interface».`
- A first visit shows a hint at the top of the stage: `Find a class above, or click a folder to zoom in. Drag to move, scroll to zoom.` A touch screen reads `tap` and `pinch`.
  The first use of the map, the search, the zoom buttons, the legend, a menu, a scenario, a choice or a highlight ends the hint. A link that names a class or a scenario does not show it, and the image of a scenario does not show it.
- While the first model loads, the stage names it, for example `Loading the App model.`
- The zoom buttons and the legend share one row at the bottom left, the zoom buttons first, so the Tab key follows the order that the eye reads. An open legend that the row does not hold wraps above the zoom buttons.
- «Fit» shows the whole canvas. The smallest zoom is 0.03, or the fit zoom when the canvas needs less, as the App model does on a phone. A zoom out from the fit never zooms in.
- On a phone the side panel is a bottom sheet. Its handle is a button: it grows the sheet to the height of the stage, and shrinks it again.

#### Focus

A highlight on the full diagram can light boxes that are far apart. «Focus» draws only the lit types and the lit lines, and leaves out the rest.

- The button «Focus» sits in the chip at the top of the stage, beside the name of the lit set. While the focus is on, «Back to the full diagram» takes its place.
  It works for each set of the highlight menu. A scenario with no highlight shows the same chip, with the types that it names: its extension points, its added boxes and the types of its edited files.
  With a highlight and a scenario, the highlight is the set. The marks of the scenario (added, edited, extension point) still show.
- The focus has one band per layer, from layer 4 down to layer 1. A layer with no lit type has no band.
  In a band, the types of a use case keep the order of the flow, as in the side panel. The types of any other set come by name.
- A band wraps its boxes into as many rows as it needs, so the reader pans down and never to the side. Only a box that is wider than the stage makes its band wider.
  The rows wrap again when the width of the stage changes: for a new window size, and when the side panel opens or closes.
- Each box shows its members. The zoom starts at 1.2. It goes down to 0.9 for a wide box on a phone, the lowest zoom that shows the members.
  The density does not apply, so its switch is disabled.
- The lines run between the rows and between the boxes, never over a box that they do not join. Each line keeps its kind, and its label shows for a chosen class.
  The lines of one kind into one type share a trunk. Two other lines keep separate tracks, and the room between two rows grows with the tracks.
  An other use is a line too, and «Lines» hides it with its kind.
- A choice works as on the full diagram, and it fades the other boxes of the focus. Only a relation with a lit line keeps its neighbor.
  A choice of a type that is not in the focus goes back to the full diagram, with the highlight still on.
- Another highlight draws the focus of the new set. «Clear», another scenario, «No scenario» and another repository end the focus.
- «Back to the full diagram» gives back the view from before the focus, and keeps the highlight. A window of another size gives the fit.
  The view moves when it would show no box of a choice or of a highlight made in the focus.
- The chip comes before the canvas in the page, so the Tab key reaches its buttons before the boxes.
- The address does not tell the focus, and the image of a scenario never shows it.

`page/src/focus.js` computes the layout in the browser, from the box sizes of the positions file. The build writes nothing for it, and it needs no library.
It gives the shape of one density of the positions file, so the code of the full diagram draws it.

#### Scenarios

A scenario of `scenarios.json` (section «Scenarios» above) shows on the same model, so it names only types that the code has.

- The tool bar has a scenario selector. It lists the scenarios of the loaded repository, after «No scenario». A repository with no scenario file lists «No scenario» only.
- With a scenario, the page draws a copy of the model with the added boxes. `page/src/scenario.js` makes that copy for the build and for the page, so the line indexes of both agree.
- Each group that holds an `unchanged` type fades. A box that the scenario names keeps its ink, also in a group that fades.
- Each extension point lights, with the thick border of the highlight menu.
- Each added box has a solid border in the focal color and the mark `new` on its bottom edge. It sits in the group of its file.
  Its line to the type that it implements or extends has the same color, and keeps the dashes and the arrowhead of its kind.
- Each box of an edited file carries the mark `edited` on its bottom edge. An added box carries `new` only.
- The side panel shows the scenario: a link to its `source`, each edited file with its `change` line and the types in it, then the added boxes, the extension points and the unchanged types.
  An edited file with no type in the model shows too, with a note. A click on a type chooses it. When the choice ends, the panel shows the scenario again.
- The address names the scenario after a `~`: `#app~fifth-variant`, or `#app-GameEngine~fifth-variant` with a chosen class. A link opens it. «No scenario» takes the scenario out of the address.
  A linked scenario whose positions do not load leaves the model alone on the page, and keeps its `~<id>` in the address, so a reload tries it again.
- «No scenario» gives the page of the model alone, the same page as with no scenario file.
- The legend lists the marks of the scenario while one shows.

#### Zones, labels and trunks

- A folder with 48 types or more is zoned. The two real models give the value: App `domain/engine` holds 105 types, and the next largest folders hold 40 (API `adapters/http`) and 34 (App `application`).
  In a zoned folder each view frame is a zone, with a corridor of 144 units to the next zone. A type with no view goes to the zone `in no view`.
  The router pays for each step inside a zone or a folder that a line does not join, so the lines take the corridors.
- The frame of a zone is a plate with the fill of a view frame, so the reader sees where the zone ends. No frame has a border or a dash, and each one keeps its fill at every zoom level (see «Colors»).
- At the far zoom level, the lines between two zones of one zoned folder hide. The zone labels say what each zone holds.
  Those lines show at the middle and near levels, for the chosen class, and for a pattern highlight.
- At the middle level, a line between two zones or two folders is a ghost line: thin, and lighter than the other lines.
  A ghost line takes full ink when one of its ends is chosen, hovered or highlighted. At the near level every line has full ink.
- Each folder frame and each zone frame keeps a label room at the top. The far label of the zone lives in that room, so it covers no box and no other label.
  The room is as high as a label of one line at 0.8 of its size, at the fit zoom of a 1440 by 900 window. The packer runs three times, because the fit zoom depends on the size of the canvas.
  On screen, a label keeps its size while its room holds it, then shrinks to 0.6 of its size, then hides. It moves right, inside its room, past a band label.
- Each band keeps a label room at its top left for the band label. The room is as high as the top padding of the band, so no folder frame of the band overlaps it.
  The top padding aims to hold the band label with a gap of 8 pixels above and below, at the fit zoom of a 1440 by 900 window. The padding is 168 units or more. The same three passes of the packer give it.
  The last pass can make the canvas a little larger, so the gap at the final fit zoom can be smaller. On the App model it is about 5 pixels.
  The room is as wide as the band label text at that zoom, with its left offset of 16 pixels and a gap.
  On screen, the band label sits in the middle of the height of its room and keeps a gap of 4 pixels or more to its edges.
  When the room is too small for that, for example below the fit zoom, the label shrinks to fit the room, down to 0.6 of its size, and then hides.
  On the far map, a band label also sticks to the top left of the visible part of its band.
- The `implements` lines into one type enter it on one side and meet in one port, so they share one trunk. The `extends` lines do the same.
  The side is the one that most of these lines would take.
- A step beside a line to another target, one track away, costs more than two bends. So long parallel lines keep two tracks apart.

#### Zoom and the preview

A change of the scale makes the browser lay out every text again and draw every shape again. On the App model that costs 15 to 25 ms for each wheel event.
So the page does not draw each step of a zoom. It keeps two views: the asked view, which is what the reader wants, and the drawn view, which is what the SVG holds.

- While the scale changes, the page draws the SVG at most once in 120 ms (`DRAW_MS` in `page/src/view.js`), and once more when the scale rests.
- Between two draws the page shows a preview: it scales and moves the drawn picture with a CSS transform on the canvas, which needs no layout and no drawing.
  The text of a preview is a little soft. On a zoom out, the edge of the stage is empty until the next draw.
- A pan keeps the scale, so it draws at once.
- While the scale changes, a level switch has no fade. A fade of every text draws the whole diagram on each frame.
- A box that takes the focus from the keyboard comes into view. A mouse press also gives the focus, but it starts a drag, so it does not move the view.

### Build

```sh
cd tools/drawio-clases/page
npm ci --ignore-scripts
node build.mjs <out>/hexablock-api.model.json <out>/hexablock-app.model.json --out <site>
```

The build writes a static site into `<site>`:

| File | Content |
|---|---|
| `index.html` | the page, as a full HTML document |
| `<repo>.model.json` | the model, byte for byte as `merge.mjs` wrote it |
| `<repo>.positions.json` | the box, frame, band and line positions of both densities, and the label rooms |
| `<repo>.scenarios.json` | only with a scenario file: that file, byte for byte |
| `<repo>.scenario-<id>.positions.json` | only with a scenario file: the positions of one scenario, the layout of a copy of the model with its added boxes |

The build reads `<repo>.scenarios.json` next to each model when it exists. `scenarios.mjs` writes that file, with the layer and the part of each added box.
For each scenario, the build lays out a copy of the model with the added boxes, through the same layout, and writes its positions file.
The lines of the added boxes come after the edges of the model, so the edge index `i` of a line means the same edge in both positions files.
`index.html`, `<repo>.model.json` and `<repo>.positions.json` have the same bytes with or without a scenario file.
A scenario file that is not JSON, or an added box with no layer, part or file, or with a line to a type id that the model does not have, gives one `error:` line and writes no file.

In the positions file, each line has the edge index `i`, its kind `k`, its points `p` and its label point `lb`. A line between two zones has `zx: 1`.
Each folder frame and each zone frame has its label room `lb` as `[x, y, w, h]`. A zone frame has `zone: 1` and the ids of its boxes in `ids`.
Each band has the label room `lb` of its band label as `[x, y, w, h]`, at the top left corner of the band.

The page loads the two data files of a repository with a relative `fetch`.
It also asks for the scenario file. Only a missing file (404) gives no scenario, and the browser logs one 404 for it.
Another failure, such as a network error, another status or a body that is not JSON, shows the model with no scenario and a status line. The next load of that repository asks again.
The positions of a scenario load when the reader picks it.
The repository switch has one button per model, in the order of the arguments, and the first model opens by default.
The link key of a repository is its name without the `hexablock-` prefix, for example `app` in `#app-GameEngine`.
`--artifact` writes the page as `diagrama-clases-hexablock.html` instead: the same page as a fragment with no doctype, `html`, `head` or `body` tag, for a claude.ai artifact. The data files stay the same.
A wrong argument or a model that does not have the shape of `MODEL.md` gives one `error:` line, writes no file and ends with exit code 1.
The build needs no browser, and the same models always give the same bytes.

### View the site

`fetch` does not read `file://` addresses, so serve the site over HTTP:

```sh
cd <site>
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open `http://127.0.0.1:8000/`.

### Published site

The workflow `.github/workflows/class-diagram-site.yml` publishes the page to GitHub Pages at <https://hexablock-suite.github.io/.github/diagram/>.
The same deploy publishes the landing page of the suite at the root (`tools/landing`) and the docs of both products under `docs/` (`tools/docs-site`), since Hexablock-Suite/.github#29.
Before #29 the page lived at the root. The landing page sends an old address whose hash the page reads, such as `/.github/#api~database-engine`, to `diagram/` with the same hash, so every link that names the old address still opens the page.
`d2/` and `scenarios/` keep their addresses.
It clones `hexablock-api` and `hexablock-app` at their `main`, runs `merge.mjs` on each one, builds the page and deploys it.
After `merge.mjs`, it runs `scenarios.mjs` on each product that has `docs/architecture/scenarios.json`.
`scenarios.mjs` writes its output next to the models, so the build finds it and the page lists the scenarios of that product.
After the build, it runs `page/export.mjs` into `<site>/scenarios/`, so the site publishes `scenarios/<repo key>-<scenario id>.png` (see «Render», «Scenario images»).
With no scenario file in either product, that step needs no browser, writes nothing and ends with exit code 0.
A failed export stops the build before the deploy, so the site keeps its last good version, as a model violation does.
No product repository commits its model, so the site always shows the code of `main` at the time of the build.

| Start | When |
|---|---|
| push | a push to `main` of this repository that touches the tool or the workflow |
| workflow_dispatch from a product | a push to `main` of hexablock-api or hexablock-app: its workflow `site-dispatch.yml` starts this workflow |
| schedule | every six hours |
| «Run workflow» | by hand, in the Actions tab or with `gh workflow run class-diagram-site.yml` |

A product repository starts this workflow with a token of the GitHub App `hexablock-site-dispatcher`, not with the token of the organization GitHub App, which only reads contents. The dispatcher App has only the Actions permission, and only this repository installs it, so its token can start a workflow here and can read or change no code. Each product repository keeps its credentials in the variable `SITE_DISPATCH_CLIENT_ID` and the secret `SITE_DISPATCH_PRIVATE_KEY`. When a dispatch fails, the site is up to date at the next scheduled run, or at once with «Run workflow».
A violation in a product model or in a scenario file stops the build, and the site keeps its last good version.
The Pages source of this repository must be «GitHub Actions» (Settings > Pages).

### Glyph table

The width of a box depends on the width of its texts in Young Serif 400. `page/glyphs.json` holds the widths at 12 px; the build and `gen.mjs` scale them to the size of each text.
`page/glyphs.json` holds the width of each printable ASCII glyph, of the guillemets and of the middle dot, and the kerning of each glyph pair, upright and italic, as Chromium measures them.
The face has no italic, so the italic table holds the oblique of the browser, with the upright widths. The upright widths equal the advance widths of `YoungSerif-Regular.ttf` of the app.
The build adds these widths, so it gives the same box widths as the browser.
A character outside the table counts as the widest glyph.

Run `node glyphs.mjs` in `page/` when the page changes the font or the weight of the box texts, or when a name uses a character outside the table.
The script needs a local Chromium (`CHROME_BIN`, the Playwright browsers or the `PATH`) and network access to Google Fonts.
When Young Serif has no loaded face in the browser, or a face of it failed, the script ends with an error and writes no `glyphs.json`: widths of a fallback face would be wrong.
Commit the new `glyphs.json` with the change that needs it.

### Check the geometry

```sh
node geom.mjs <site>/hexablock-app.model.json <site>/hexablock-app.positions.json
```

`geom.mjs` prints, for each density, the count of boxes, frames and lines, the boxes that overlap, the lines that cross a box that they do not join, and the line ends off their box.
It also prints the pairs of close parallel lines (12 units apart or less, side by side for more than 200 units), and the label rooms that cover a box or another label room.
The tests of `page/test/` run the same checks on the fixture models: no box overlap, no line across a foreign box, no label room over a box or a label, and an `aggregation` edge in the positions with its kind.
