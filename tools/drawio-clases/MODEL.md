# Class model of the draw.io generator

One JSON file per repository holds the class model.
`extract.mjs` reads the code, `views.mjs` reads the class views, and `merge.mjs` joins both into the model.
`gen.mjs` reads the model and writes one multi-page `.drawio` file.
`check.mjs` reads the `.drawio` file and checks the notation rules.
`mermaid.mjs` reads the model and writes Mermaid class diagrams as Markdown files.
`d2.mjs` reads the model and writes one D2 file for each class view.
`scenarios.mjs` checks the scenario file of a repository against the model.
This file is the contract between those scripts. Change it before you change the shape of the model.

## Top level

```json
{ "repo": "hexablock-app", "head": "64dee55", "parts": [], "types": [], "edges": [] }
```

`head` is the short id of the commit that `extract.mjs` read. It ends with `-dirty` when `merge.mjs --working-tree` read an uncommitted change of `src/` or `app/`.

`parts` lists the parts in page order. Each part is `{ "id": "engine", "title": "Engine" }`.

| Repository | Part ids, in page order |
|---|---|
| `hexablock-app` | `engine`, `variants`, `usecases`, `adapters`, `infrastructure` |
| `hexablock-api` | `domain`, `usecases`, `adapters`, `infrastructure` |

The part `adapters` holds layer 3 (`src/adapters/`). The part `infrastructure` holds layer 4 (`src/infrastructure/`).
A part should hold the types of one layer.
A part over two layers can put its planned group `<part>|planned` in two bands of page 1. On another part page, it can put its reference group `ref|<part>` in two bands.
These two groups then get one cell id, and check (g) of `check.mjs` fails.

`aggregates` is present only when the config lists aggregates. Each one is `{ "root": "User", "title": "Aggregate · User", "members": ["PasswordHash"] }`: the id of the root, the label of its frame and the ids of its members. `gen.mjs` draws one group for each one.

## Type

| Field | Value |
|---|---|
| `id` | Unique in the model. The type name, or `Name@path` when two types share a name. |
| `name` | The name in the code or in the view. |
| `kind` | `class`, `interface`, `union`, `type`, `enum`, `const` (an `export const` object that a view draws as a class) or `component` (a function component that a view draws: a function with a PascalCase name in a `.tsx` file of `src/` that the file exports with `export`, `export default Name;` or `export { Name }`, or the default export of a route file of `app/`). |
| `abstract` | `true` for an abstract class. |
| `status` | `code` when the type exists in `src/` or `app/` at `head`. `planned` when only a view draws it. A type that the config confirms is `code` too («Confirmed marks»). A declaration of `app/` that no folder of the config holds is no code type: a view box of its name stays `planned`, and `merge.mjs` prints one `warning:` line for it when it is exported or a view draws it. |
| `sprint` | `"Sprint N"` when a view marks a planned type with that stereotype, else `null`. A type with `status: code` always has `null`. |
| `stereotypes` | Stereotype names without guillemets, for example `["Strategy"]`, `["port"]`, `["aggregate root"]`. `merge.mjs` adds `enumeration` to a `union`, `component` to a `component`, `interface` to an interface with no other stereotype, and `dataType` (or the `stereotypeFor` name of the config) to a code class with no operation. An interface never gets `dataType`. The generator adds `planned` for a planned type. |
| `layer` | Clean layer, `1` (entities) to `4` (frameworks and drivers). |
| `part` | One part id of the top level. |
| `file`, `line` | Repository-relative source path and line. `null` for a planned type. A confirmed type has the `file` of its entry, and its `line` is `null`. |
| `typeParams` | `[{ "name", "constraint", "default" }]`, the UML template parameters. |
| `attrs` | `[{ "vis", "name", "type", "static", "readonly", "optional" }]`. `vis` is `+`, `-` or `#`. The attributes of a `component` are its props: each property or method signature that the source declares for its first parameter. A method signature gives a function type, for example `(at: Coord) => void`. |
| `ops` | `[{ "vis", "name", "typeParams", "params", "ret", "abstract", "static" }]`. `typeParams` holds the operation's own type parameters in the shape of the type's `typeParams`, and is `[]` when it has none. `params` is a list of `"name: Type"`. `ret` is `null` only for a constructor. |
| `values` | The literals of a `union` or the members of an `enum`. A type alias is a `union` when every member of its union is a literal, a reference to an alias that resolves to literals, or `(typeof LIST)[number]` of an `as const` array of literals. `values` then lists the literals in the order of the source, once each. Its use lines to the aliases stay. |
| `alias` | The aliased type text of a `type` that is not an object or a literal union, else `null`. A union with one member that no literal resolves, such as an interface, a generic alias or an enum, stays a `type` with its text here. |
| `views` | The view files that draw the type, for example `["engine-1-turn"]`. |
| `requirement` | The requirement ID that a view prints under a use case, for example `"APP-FR-02"`, else `null`. |

A type with `status: code` takes its members from the code.
A planned type takes its members from the views.
A view can also plan one member of a type that exists, for example `GameEngine.undoable()`.
That member keeps its place in `attrs` or `ops` and adds `"planned": true` and `"sprint": "Sprint N"` or `null`.
The generator prints it with its «Sprint N», or with «planned» when the view gives no sprint.

## Edge

| Field | Value |
|---|---|
| `from`, `to` | Type ids. `from` is the holder, the caller or the subtype. |
| `kind` | `use`, `implements`, `extends`, `aggregation` or `composition`. |
| `label` | Text next to the line. An attribute use carries its name and multiplicity (`games 1`, `history 0..1`, `cells 0..*`). A collection is `0..*`, never a bare `*`. When a view draws the same line with `1..*`, the model takes `1..*`. A view never widens `0..1` or `1`. A `new` carries `«create»`. Any other use carries the operation that uses the type, for example `execute()`. A use inside a top-level function of the same file counts for the operation that names that function in a call, a JSX tag, or a reference to the function as a value. A `typeof` type query reads no function. An object literal with a method is a receiver object: it counts as a use of the model types of its contextual type, the interface that it implements. A top-level function of another file gives only its receiver objects, and those of the functions that it calls; its other uses stay unread. A value use of a top-level `const` that holds no function, in the same file or imported, counts as a use of the model types of its value type. A type argument of a heritage clause carries `«bind»`. An `aggregation` with the pattern `Decorator` carries the role `decorate` and the multiplicity instead of the attribute name, for example `decorate 1`. The code gives that multiplicity for an edge with `status: code`, and the view gives it for a planned edge. A class with the decorator `@Module` of `@nestjs/common` uses each class that its `providers` provide, and that use line carries the verb `provides`. A provider provides the class that it names bare, or that `provide`, `useClass` or `useExisting` names. A `useFactory` function provides each class that it creates with `new`, also inside a top-level function of the same file, and the class that its return type names. An injection token, an interface and a type alias name no class, so they give no line. No other decorator gives a line. A use that comes only from a type alias, or that a view draws with no text, carries the verb `uses`, as the hand-drawn views write it. `null` for `implements`, `extends` and a use of a `component` that no prop holds. |
| `pattern` | The GoF pattern that a diamond makes visible, for example `Strategy`. Required for `aggregation` and `composition`, else `null`. |
| `status` | `code` when the code has the dependency at `head`. `planned` when only a view draws it. A line that the config confirms is `code` too («Confirmed marks»). |
| `views` | The view files that draw the edge. Empty for an edge that only the code has. |

A use line that only a view draws has the status `code` when a member of `from` calls an operation that `to` declares. Its `label` names that member.
A realization that only a view draws to a type alias has the status `code` when the alias is one binding of an interface and `from` realizes that interface with its own type parameters only.
A `use` from a decorator to a type argument of the type that it wraps carries no name of that attribute.

## Confirmed marks

`extract.mjs` does not read every part of the code. It reads no plain function, so a view that draws a file of functions as one box gives a planned type.
The optional key `confirmed` of `classes.config.json` names the boxes and the lines that a view draws, that the code has and that the generator does not read.

```json
{
  "confirmed": {
    "types": [{ "name": "gameUseCases", "file": "src/infrastructure/game-use-cases.ts", "reason": "a file of functions" }],
    "lines": [{ "from": "CompositionRoot", "kind": "use", "to": "gameUseCases", "reason": "the root calls buildGameUseCases()" }]
  }
}
```

| Field | Value |
|---|---|
| `types` | One entry for each confirmed type. `name` is the name in the view, and `file` is the repository-relative path of the code. |
| `lines` | One entry for each confirmed line. `from` and `to` are type names or type ids. `kind` is the kind of the line in the model: `use`, `implements`, `extends`, `composition` or `aggregation`. |
| `reason` | One text that says why the generator does not read the mark. The planned report prints it. |

Rules:

1. A confirmed type has the status `code`, its `file`, and the layer and the part that the `folders` of the config give to that file. So its box sits in the group of that folder.
   It has no sprint, and its members lose their planned mark too. A confirmed type with no operation gets `dataType`, or its `stereotypeFor` name, as any code class does.
2. A confirmed line has the status `code`. Its label and its kind stay. A line of a confirmed type stays planned until an entry names the line.
3. These entries are violations, and `merge.mjs` exits 1: a `file` that does not exist in the repository, that is not in its normalized form (`src/x.ts`, never `./src/x.ts`) or that no folder of the config holds, an empty `reason`, a second entry for one mark, and an entry that matches no planned type or planned line of the views.
   A violation changes no mark. So when the code gives a type that the config confirms, its entry must go.
4. Without the key, each mark that only a view draws stays planned.

The key has no entry for one member of a code type. Remove such a member from the view, or name its code equivalent in `staleMembers`.

## Layout file

The layout file is optional. It fixes the order of the class diagram across generations.
`gen.mjs --layout <layout.json>` reads it, and `pin.mjs` writes it from a `.drawio` file that a person edited in draw.io.
Each repository keeps it at `docs/architecture/classes.layout.json`, next to `classes.config.json`.

```json
{
  "pages": {
    "all-classes": {
      "1": [
        { "group": "core|src/domain/engine", "types": ["Rules", "Engine", "Phase", "Outcome"] },
        { "group": "core|planned", "types": ["MoveHistory"] }
      ]
    },
    "part-core": {
      "4": [{ "group": "ref|shell", "types": ["WebServer"] }]
    }
  }
}
```

| Field | Value |
|---|---|
| `pages` | One entry per page, by page id: `all-classes` for page 1, `part-<part id>` for a part page. |
| page entry | One entry per layer band, by layer `"1"` to `"4"`. |
| band entry | The groups of the band, in order. Each group is `{ "group", "types" }`. |
| `group` | The group key of `gen.mjs`: `<part>|aggregate <root id>` for the types of an aggregate, `<part>|<source folder>` for other code types, `<part>|planned` for planned types, `ref|<part>` for the reference boxes of a part page. A key is unique inside one band of one page. |
| `types` | Type ids of the group, in order. `gen.mjs` places them left to right and wraps them into rows. |

Rules:

1. The layout fixes order only. It fixes no position, no gap, no row break and no line route. `gen.mjs` computes them again in each generation.
2. A page, group or type that the layout names and the model does not have is skipped. `gen.mjs` prints one warning line for each.
3. A group that the model has and the layout does not name comes after the named groups of its band, in the computed order.
   A type that the model has and the layout does not name comes after the named types of its group, in the computed order.
4. The model decides the group of a type. A layout entry cannot move a type to another group.
   The model also decides the view frame of a type in a large group (README, «Pages»). The frames follow the first appearance of their view in the box order of the group.
5. With no layout file, `gen.mjs` uses the computed order. The same model and the same layout file give the same bytes in every run.
6. A layout file that is missing, is not JSON, or has another shape than this section gives stops `gen.mjs`. `gen.mjs` prints one `error:` line, writes no file and ends with exit code 1.

## Scenario file

The scenario file is optional. It lists the extensibility scenarios of one repository.
A scenario says what a developer adds, implements and edits for one kind of change, and what stays the same.
Each repository keeps it at `docs/architecture/scenarios.json`, next to `classes.config.json`.
`scenarios.mjs` checks it against the model and the repository (README, «Scenarios»).

```json
{
  "scenarios": [
    {
      "id": "fifth-variant",
      "title": "A fifth variant: Hexa Fill",
      "source": "docs/EXTENSIBILITY.md",
      "extensionPoints": ["IVariantFactory", "BaseGameRules", "IScoringPolicy"],
      "adds": [
        { "name": "FillRules", "kind": "class", "stereotypes": [], "file": "src/domain/variants/hexa-fill/fill-rules.ts", "extends": "BaseGameRules" },
        { "name": "FillScoring", "kind": "class", "stereotypes": [], "file": "src/domain/variants/hexa-fill/fill-scoring.ts", "implements": "IScoringPolicy" }
      ],
      "edits": [
        { "file": "src/infrastructure/registered-games.ts", "change": "one entry in registeredGames()" }
      ],
      "unchanged": ["GameEngine", "GameFactory", "GamePresenter", "GameRegistry"]
    }
  ]
}
```

| Field | Value |
|---|---|
| `id` | Unique in the file. Lowercase letters, digits and `-`. It names the image. |
| `title` | The title of the scenario on the page and in the image. |
| `source` | The document that gives the steps, repository-relative. |
| `extensionPoints` | Type ids of the model that the scenario implements or extends. |
| `adds` | The new boxes. `name`, `kind` and `stereotypes` as «Type» gives them. `file` is the path of the new file. `implements` or `extends` names a type id of the model. |
| `edits` | The existing files that change, each with one line `change`. |
| `unchanged` | Type ids of the model whose groups do not change. |

Rules:

1. A scenario finds existing code by type id, never by folder. A folder split moves a type to another group, and the scenario still finds it.
2. The `file` of an added box is only the place of a new file. The `folders` of `classes.config.json` give its layer and its part, as they do for a code type in `merge.mjs`. The longest folder path that holds the file wins.
3. With no violation, `scenarios.mjs` writes `<repo>.scenarios.json`, where `<repo>` is the `repo` of the model.
   It holds `{ "scenarios": [] }` with the scenarios of the file, and each added box also has its `layer` and its `part`.
   Each `file` of `edits` has its normalized repository-relative path there, the form of the `file` of a type.

## Invariants

1. Every `from` and `to` is the `id` of a type in the model.
2. An `aggregation` or a `composition` joins two types of the same layer and names its `pattern` (rule 11 of `classes.md`, «How to read it»). Every other attribute is a `use`.
   An attribute whose type is a type parameter with a constraint uses the constraint, for example `inner: TInner` with `TInner extends IScoringPolicy`.
   An `aggregation` with the pattern `Decorator` carries the label `decorate` and its multiplicity. Every other diamond carries the attribute name and its multiplicity.
   A use line has a label, except a use of a `component` that no prop holds. A multiplicity is `1`, `0..1`, `0..*` or `1..*`.
3. The model has at most one edge for each pair of `from`, `to` and `kind`. A pair with `implements` or `extends` has no `use` edge too.
4. Types sort by `layer` from 4 to 1, then `part`, `file` and `name`. Edges sort by `from`, `to` and `kind`.
5. The model has no timestamp, so the same commits always give the same bytes.
6. Each type of an aggregate, its root included, is a type of the model, sits in the layer and the part of the root, and is in one aggregate only.
