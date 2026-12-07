# Publishing knowledge notes to the site

The Knowledge Universe reads one file: `src/knowledge/graph.json` (schema in `src/knowledge/schema.ts`). Every node
gets its own prerendered page at `/knowledge/<id>/`, and the home page lists every node by category.

Two kinds of nodes live in it:

- **Curated nodes**: the 60 nodes migrated from the previous site (`src/lib/knowledgeData.js` at commit eaa2eaa1).
  Edit them by hand in `graph.json`. The importer never changes or replaces them.
- **Imported nodes**: public Obsidian notes merged in by `scripts/import-obsidian.ts`. Their `sourceReferences`
  start with `obsidian:` and their edges have `grounding: "note"`.

No real vault note has been imported yet. Importing is a deliberate step the owner runs.

## The allowlist rule

A note is published **only** when its frontmatter says `public: true`. Everything else is skipped: notes without
frontmatter, `public: false`, hidden folders (`.obsidian`, `.trash`, anything starting with a dot) and symbolic
links (never followed out of the vault). A link to a note that is not public is dropped, and so is its title: the
link keeps only its alias, if it has one. A private note's name never reaches the site.

## Note format

```markdown
---
public: true            # required, exactly true
category: backend       # required: frontend | backend | ai | iot | devops | ventures
type: concept           # optional: technology | concept | project | experience | service | note (default note)
title: Queue design     # optional, defaults to the file name
id: queue-design        # optional, defaults to the slug of the title; lowercase letters, digits and dashes
summary: One sentence.  # optional, defaults to the first paragraph
tags: [laravel, queues] # optional
related: ["[[laravel]]", "[[Rate Limits]]"]   # optional links, same rules as [[wiki links]]
projects: [binaqi]      # optional, only ids from src/content/projects.ts are kept
---
Body text. [[Wiki links]] to other public notes or to graph nodes (by id or label) become edges.
```

## What the importer does

1. Lists every `.md` file under the vault folder (hidden folders and symbolic links skipped).
2. Keeps only `public: true` notes with a known category and a valid id. A note whose id matches a curated node, or
   another note, is skipped with a reason.
3. Turns the body into plain text: HTML, scripts, styles, iframes, comments (`%% %%`), code blocks, embeds
   (`![[...]]`), images and link URLs are removed; link text stays. At most 8 paragraphs of 1,200 characters, and a
   summary of 280. The site escapes the text again when it renders.
4. Resolves `related:` and `[[wiki links]]` against public notes and existing graph nodes. Each resolved link
   becomes one `related-to` edge with `grounding: "note"` and a plain description ("The public note X links to Y.").
   Unresolved links are counted and dropped.
5. Drops a note with no resolved links (it would be an orphan), and repeats until stable.
6. Removes the previous import first (nodes from `obsidian:*`, edges with `grounding: "note"`), so running it again
   replaces, never duplicates.
7. Runs the same validator as the build (`src/knowledge/validate.ts`). If the merged graph is invalid, **nothing is
   written**.

## Running it

```bash
# preview: prints what would be imported and skipped, writes nothing
npm run import:obsidian -- --vault "C:/path/to/Vault/Public" --dry-run

# write src/knowledge/graph.json
npm run import:obsidian -- --vault "C:/path/to/Vault/Public"

# then check and rebuild
npm test && npm run build
```

Point `--vault` at the narrowest folder that holds the notes you mean to publish, not the whole vault. The
allowlist protects private notes, but a smaller folder is easier to review. Read the `--dry-run` output and the
`git diff` of `graph.json` before committing.

## Checks

- `tests/import-obsidian.test.ts`: fixture notes (public, private, no frontmatter, hidden folder, clashing id,
  orphan, bad category, HTML and script injection) prove the allowlist, the sanitising, the edges, the re-import
  and that curated nodes are never touched.
- `tests/graph.test.ts` and the build (`vite.config.ts`, `buildStart`) validate the graph: unknown references,
  duplicate ids and relationships, self-loops, orphans, unknown categories, types and groundings.
