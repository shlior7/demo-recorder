# demo-recorder

**Polished, narrated demo videos of any web app — recorded by your coding agent, posted to your PR.**

A [Claude Code](https://claude.com/claude-code) plugin (also a plain CLI) that drives a real flow in
your running app with Playwright and produces a video that looks hand-made: a human-like cursor,
a caption bar above the app with the current step, arrow callouts on the exact change, camera zoom
on the key moments, clean screenshots of the components that changed, dead time (spinners, AI
answers) fast-forwarded, and — optionally — a realistic voice reading each step. Then it can post
the video and screenshots to the pull request.

![A recorded frame: caption bar above the app, zoom, callout with arrow and ring](docs/preview.png)

- **Zero footprint in your repo** — Playwright lives in `~/.demo-recorder`; nothing to install in the app.
- **Demos are data** — a JSON manifest of steps you can edit and re-run (or a Playwright spec when you need logic).
- **Per-project settings** — URL, start commands, auth, never-click rules — in one `project.json`.
- **Captions never cover the app** — the step title sits in a fixed bar above the page, in the same spot all video long.
- **Optional voice-over** — `--voice` reads each step title aloud with [Chatterbox](https://github.com/resemble-ai/chatterbox) TTS, clear and natural, at the energy you pick; local, free, cached.
- **Verified, not hoped** — every run emits a frame per caption and a contact sheet to check before sharing.
- **PR-ready** — inline video in the PR comment, screenshots in a grid, or a per-PR page with one tab per recording.

## Install

**As a Claude Code plugin (recommended)** — inside Claude Code:

```
/plugin marketplace add shlior7/demo-recorder
/plugin install demo-recorder@demo-recorder
```

Update later with `/plugin` → Installed → demo-recorder → Update.

**As a plain skill** (no plugin system):

```bash
git clone https://github.com/shlior7/demo-recorder ~/demo-recorder
ln -s ~/demo-recorder/skills/demo-recorder ~/.claude/skills/demo-recorder
```

**As a CLI** (no agent): use `skills/demo-recorder/record-demo.sh` directly — everything below works by hand.

### Requirements

- Node.js 18+ and `npm` (Playwright + Chromium are installed into `~/.demo-recorder` on first run)
- `ffmpeg` + `ffprobe` (**required**: mp4, caption bar, fast-forward, voice track, contact sheets). Use your
  own (`brew install ffmpeg` / `apt install ffmpeg`), or run `record-demo.sh setup ffmpeg`, which downloads
  a static build (~60 MB, one time) into `~/.demo-recorder/ffmpeg`. Nothing downloads unasked: `brief`
  reports it, and the agent asks you first. A take won't start without it unless you pass `--no-ffmpeg`,
  which records a raw `.webm` only. `DEMO_FFMPEG=/path` picks a binary.
- `git`, and the [`gh` CLI](https://cli.github.com) logged in — only for posting to PRs
- macOS or Linux (importing an existing browser login with `--from` is macOS-only)
- Presentation mode only: Node.js 22+ — `record-demo.sh setup hyperframes` installs [HyperFrames](https://github.com/heygen-com/hyperframes) (~130 MB + a headless Chrome) into `~/.demo-recorder/hyperframes`
- Voice only: Python 3.10+ — `--voice` installs Chatterbox (PyTorch + ~3 GB of model weights) into `~/.demo-recorder/voice` on first use; Apple Silicon (MPS) or a CUDA GPU makes it fast

## Try it in 1 minute

```bash
R=~/.claude/skills/demo-recorder   # or the plugin's skills/demo-recorder directory
$R/record-demo.sh <path-to-this-repo>/examples/todomvc.json --open
```

This records a 30-second tour of the public [TodoMVC demo](https://demo.playwright.dev/todomvc) and
prints `file://` links to the video, screenshots and verification frames.

## Use it on your app

With Claude Code, just ask — the skill does the rest:

> *"Record a demo of what changed on my branch"* · *"Record PR 123 and post it to the PR"* ·
> *"Make a walkthrough video of the new checkout flow"*

The agent reads the diff, plans a storyboard, starts the right servers, writes a manifest, records,
checks every frame, and hands you the video. By hand:

```bash
cd my-app
$R/record-demo.sh init          # scaffolds ~/.demo-recorder/projects/my-app/project.json (detects dev script + port)
$R/record-demo.sh up            # starts your app from project.json, waits until it answers
$R/record-demo.sh probe --url http://localhost:3000/settings   # ARIA tree + screenshot to pick locators
$R/record-demo.sh ~/.demo-recorder/projects/my-app/demos/settings.json --open
$R/record-demo.sh down
```

## Project settings — `project.json`

Everything that differs between apps. Created by `init`; lives in
`~/.demo-recorder/projects/<name>/project.json` (personal) or `<repo>/.demo-recorder/project.json`
(`init --team`, commit it to share with your team). See [`examples/project.json`](examples/project.json).

| key | what |
|---|---|
| `baseUrl` | where the app is served |
| `start[]` | processes to run: `{ name, cwd, command, ready, env }` — `ready` is a URL that answers once up |
| `setup` | readies a fresh checkout (`yarn install`) — `record-demo.sh worktree <ref>` runs it when the cached worktree's HEAD moves |
| `auth` | name of a saved login (`record-demo.sh login …`) or `null` |
| `viewport`, `colorScheme` | default `1680x1050`, `light` |
| `forbid` | text patterns no demo may click (`"/delete/i"`, `"Publish"`) — a safety net for real data |
| `failOn` | error UI that makes waits fail fast (`{ "text": "/something went wrong/i" }`) |
| `localStorage` | key-prefix → value, to pre-dismiss onboarding tours and cookie banners |
| `look` | per-project caption/callout style |
| `publish` | your own upload/register step for a finished take (a CDN, an internal gallery) — runs from the repo root only with `--publish`, never on a failed take; env: `DEMO_VIDEO`, `DEMO_WEBM`, `DEMO_TITLE`, `DEMO_SHOTS_DIR`, `DEMO_CHAPTERS`, `DEMO_PROJECT_NAME` |

```json
"publish": "node scripts/upload-video.mjs \"$DEMO_VIDEO\" \"$DEMO_TITLE\""
```

**Dry runs** — `record-demo.sh <demo> --dry-run` runs every step with no video, post-production or
voice, pauses and typing instant and a 4 s action timeout: a broken locator fails in seconds. Use it
while writing a demo; film once it passes.

### The toolkit in your own Playwright specs

A repo that already films demos with its own e2e harness (its fixtures, seeded data, mock modes) can
import the same toolkit instead of keeping a copy. Pin a release tag:

```json
"devDependencies": { "demo-recorder": "github:shlior7/demo-recorder#v0.9.0" }
```

```ts
import { demo } from 'demo-recorder'; // @playwright/test is a peer dependency: your own copy is used

demo.configure({ hud: { hold: 1500, readingTime: false }, motion: { typeCapMs: 0, pace: 1 } }); // pin your timings
await demo.startRecording(page);
await demo.narrate(page, 'Open the editor');
await demo.click(page, page.getByTestId('editor-open'));
```

Outside `record-demo.sh` captions are drawn **on the page** (`hud.position: overlay`), since nothing
adds the bar afterwards. For the bar, fast-forward and an mp4 instead: `demo.configure({ hud: { position:
'top' } })`, `demo.begin()` when the page opens, `demo.saveTimeline(dir)` at the end, save the
`.webm` into `dir`, then `record-demo.sh finish <dir>`. Timing options: `hud.hold` (narrate's default
pause), `hud.readingTime` (false = a caption never waits for the previous one's reading time),
`motion.typeCapMs` (0 = no cap on typing time), `motion.pace` (× every on-camera pause; 0 = instant).
`dist/` is built from `skills/demo-recorder/runner/demo-recorder.ts` (`npm run build`) and committed.

### Sharing it with your team (and cloud sessions)

Commit `<repo>/.demo-recorder/project.json` + `NOTES.md`, and declare the plugin in the repo's
`.claude/settings.json` so everyone who trusts the folder is offered it:

```json
{
  "extraKnownMarketplaces": { "demo-recorder": { "source": { "source": "github", "repo": "shlior7/demo-recorder" } } },
  "enabledPlugins": { "demo-recorder@demo-recorder": true }
}
```

Cloud sessions (claude.ai/code) don't add marketplaces a repo declares: add the plugin to your
claude.ai account at [claude.ai/customize/plugins](https://claude.ai/customize/plugins) (add the
`shlior7/demo-recorder` marketplace there), then start a new session. The cloud VM still needs ffmpeg,
and its network allowlist may not reach Playwright's browser download — point the runner at the
VM's own Chrome. In the environment's setup script:

```bash
command -v ffmpeg >/dev/null || (apt-get update && apt-get install -y ffmpeg)
echo 'export DEMO_CHROMIUM="${CHROME_PATH:-/usr/bin/google-chrome}"' >> ~/.bashrc
```

`DEMO_CHROMIUM=/path/to/chrome` works anywhere: it skips Playwright's Chromium download and launches
that binary instead.

## Demos — JSON manifests

```json
{
  "title": "Bulk rename",
  "steps": [
    { "goto": "./items" }, { "start": true },
    { "caption": "Bulk rename · many items at once", "hold": 2000 },
    { "click": { "role": "checkbox", "name": "Select all" } },
    { "zoom": { "role": "button", "name": "Rename" }, "do": [{ "click": { "role": "button", "name": "Rename" } }] },
    { "type": { "label": "New name" }, "text": "Archived {name}" },
    { "callout": { "testId": "preview" }, "text": "Live preview of every rename" },
    { "shot": "rename-preview", "target": { "testId": "preview" } },
    { "actAndWait": { "role": "button", "name": "Apply" }, "caption": "Applying", "busy": { "css": "[aria-busy=true]" } },
    { "caption": "Done", "hold": 2000 }
  ]
}
```

Steps: `goto` `start` `request` `caption` `hud` `click` `tap` `type` `press` `wait` `waitFor`
`actAndWait` `zoom` `callout` `clearCallouts` `shot` `snapshot` (any step can be `"optional": true`).
Or let the camera place a few zooms itself: `"autoZoom": true` at the top of a manifest zooms at most once
per caption beat, on its first click on a small target (never on typing or big targets, never in the opening
2.5 s, 8 s wide between zooms), keeps the shot for nearby actions, and goes wide for a far target, a new
caption, a still and the end of the take — see [`examples/todomvc-autozoom.json`](examples/todomvc-autozoom.json),
which zooms once, on completing a todo. The zoom timing and the shot rules
come from [OpenScreen](https://github.com/getopenscreen/openscreen) (MIT).
Locators: `"Text"`, `{ role, name }`, `{ testId }`, `{ label }`, `{ placeholder }`, `{ text }`,
`{ css }`, scoped with `"in"`. `routes` replay network responses (e.g. an AI endpoint) for
deterministic takes. Full reference: the header of
[`runner/manifest.spec.ts`](skills/demo-recorder/runner/manifest.spec.ts). Need loops or logic? Write a
spec instead: `import { test, demo } from 'demo-recorder'` — see [`examples/todomvc.spec.ts`](examples/todomvc.spec.ts).

### Recording a terminal (CLI, TUI, Claude Code)

Serve it in the browser with [ttyd](https://github.com/tsl0922/ttyd) and record the page — with the
DOM renderer, so the text is real DOM that locators and callouts can find:

```bash
ttyd -p 7681 -W -t rendererType=dom -t fontSize=19 -t disableLeaveAlert=true env PS1='$ ' PAGER=cat bash --norc
$R/record-demo.sh examples/terminal.spec.ts --url http://127.0.0.1:7681
```

[`examples/terminal.spec.ts`](examples/terminal.spec.ts) types at the cursor, waits for the next
prompt, and calls out a row. Keep the whole take on that one page (navigating away kills the
shell). Recording Claude Code started from inside Claude Code? Unset the inherited `CLAUDE*`
variables before `ttyd` (`for v in $(env | grep -oE "^CLAUDE[A-Z_]*"); do unset $v; done`), or the inner session won't save
its transcript.

## Output

```
~/.demo-recorder/videos/<project>/<demo>-<timestamp>.mp4     H.264 (+ AAC voice), plays everywhere
                                  …-shots/*.png             clean stills for the PR / ticket
                                  …-steps/*.png             one frame per caption/callout — check these
                                  …-sheet.png               3×3 contact sheet
                                  …-chapters.json           every caption, callout, fast-forward and still, in final-video seconds
                                  …-presentation.mp4        with --present / `present`: the take re-cut as a presentation
                                  …-present/                its HyperFrames project, to polish and re-render
```

`-chapters.json` is for anything that plays the take — a player, the PR page, a preview inside
another recording: `[{ "t": 4.07, "end": 4.39, "kind": "fastForward", "text": "…" }, …]` with
`kind` one of `caption` · `callout` · `fastForward` (has `end`) · `still` · `cut` · `frame` (the caption
bar: `bar` px high, `at` top or bottom).

## Sharing to the PR

```bash
$R/record-demo.sh share <video.mp4> --repo <checkout> [--pr 123] [--title "…"] [--dry-run]
```

How the video travels is a setting (`record-demo.sh config share.video <mode>`):

| mode | in the PR comment | setup |
|---|---|---|
| `attach` | **plays inline**, screenshots in a grid | a GitHub web session: `record-demo.sh login github --from chrome` (or `brave`) imports your existing browser login; or `login https://github.com/login github` to log in once. GitHub has no API for comment attachments, so tokens can't do this. |
| `page` | a ▶ poster linking to a **per-PR page** — one tab per recording, seekable player, screenshot gallery | a static host (below) |
| `link` | a download link | none |

Screenshots (and the page poster) are stored on a `demo-assets` branch of the repo, written without
touching your checkout; the branch has no workflows, so it triggers no CI. The agent asks once
whether to post to PRs/tickets *always*, *ask each time*, or *never* (`share.pr`, `share.jira`).

### Hosting the per-PR page (`share.video page`)

Any static host with a CLI works — `{dir}` is the page folder, `{slug}` the per-PR name:

```bash
# Cloudflare Pages
record-demo.sh config share.page.deploy 'npx wrangler pages deploy {dir} --project-name demos --branch {slug}'
record-demo.sh config share.page.url    'https://{slug}.demos.pages.dev/'
# Amazon S3 (+ CloudFront or a bucket website)
record-demo.sh config share.page.deploy 'aws s3 sync {dir} s3://my-demos/{slug}/ --delete'
record-demo.sh config share.page.url    'https://my-demos.s3.amazonaws.com/{slug}/index.html'
# Netlify
record-demo.sh config share.page.deploy 'npx netlify-cli deploy --dir {dir} --alias {slug} --site $NETLIFY_SITE_ID'
record-demo.sh config share.page.url    'https://{slug}--my-demos.netlify.app/'
```

Optional `share.page.pull` (same placeholders) downloads an existing page first, so tabs recorded
on another machine are kept. Recordings of private work should go to a host with access control.

## Settings — `record-demo.sh config`

| key | values |
|---|---|
| `hud.position` | `top` (a bar above the page, default) · `bottom` (a bar below it) · `overlay` (floating on the page) · `off` |
| `hud.size`, `hud.theme` | `sm`/`md`/`lg`, `dark`/`light` |
| `hud.wpm`, `hud.minMs` | reading speed and floor for how long every caption/callout stays up |
| `hud.background`, `hud.color`, `hud.accent`, `hud.font`, `hud.weight`, `hud.border`, `hud.css` | the caption bar's colours and type: background, text, the accent line (default = `callout.color`), font family, weight, line px (`0` = none), and raw CSS appended last for anything else (`text-transform:uppercase`, gradients, shadows) |
| `voice.enabled` | `true` = always narrate (same as passing `--voice`; `--no-voice` overrides) |
| `voice.energy` | `calm` · `warm` · `upbeat` (default) · `rainbow` (max excitement) |
| `voice.exaggeration`, `voice.cfg`, `voice.temperature` | fine-tune the level: emotion (0.5 ≈ neutral), pacing (lower = livelier), variation (lower = steadier, clearer) |
| `voice.ref` | path to a 10–30 s `.wav` of a voice to clone (empty = Chatterbox's built-in voice) |
| `callout.color`, `callout.ring`, `callout.inShots` | colour, ring around the target, keep callouts in stills |
| `callout.textColor`, `callout.font`, `callout.css` | the callout bubble's text colour, font family, raw CSS |
| `audience` | `none` (default) · `dev` (dry) · `exec` (flattering) · `pm` (over the top): a preset of voice energy, caption size, motion and pace under your own settings. Also `--audience`, a manifest's or project.json's `"audience"` |
| `motion.zoom`, `motion.cursor`, `motion.pop` | × every zoom's scale, × cursor glide time and arc, callouts bounce in with a pulsing ring |
| `motion.autoZoom` | `true` = the camera places a few zooms itself, at most one per caption beat (same as a manifest's `"autoZoom": true`) |
| `speed` | default pace of a take (`--speed` wins) |
| `share.pr`, `share.jira` | `always` · `ask` · `never` |
| `share.video` | `attach` · `page` · `link` |
| `share.page.deploy` / `.url` / `.pull`, `share.assetsBranch` | see above |

## Voice-over

```bash
$R/record-demo.sh voice "Ask the chat for a better description"   # one-time install + a sample with your settings
$R/record-demo.sh <demo.json> --voice                              # every step title read aloud
$R/record-demo.sh revoice <take.mp4> --tries 8                      # re-read a finished take's captions, video untouched
$R/record-demo.sh revoice <take.mp4> --line "that is it" --energy rainbow --say "Rerun. That's it!"   # just one line
```

`revoice` re-reads a finished take's captions with the current `voice.*` settings, at the same moments,
and writes `<take>-revoiced.mp4`. The video stream is copied as is. `--line` (repeatable, matched
against the caption text) re-reads only those lines and keeps the rest of the audio. `--energy`,
`--exaggeration`, `--cfg`, `--temperature` and `--say` set that line's voice. `--tries N` re-reads a line
until its ending falls, keeping the lowest of N. The output has its own `-chapters.json` with the
overrides, so edits stack, and re-voicing a `-revoiced` take updates it in place. It warns if a line runs
into the next caption.

Per line in a manifest: `{ "caption": "…", "voice": { "energy": "rainbow", "say": "…" } }` (any `voice.*`
key, `say` = the words spoken) or `"voice": false` for a silent line. In a spec:
`demo.narrate(page, text, hold, { voice: { … } })`.

Each caption is spoken once it appears, and stays on screen until its line has finished — so the
video paces itself to the voice. Clips are cached by text and settings (re-takes only synthesise
what changed), and the seconds spent synthesising are cut from the video. Symbols are spoken
sensibly (`·` and `—` become pauses, `→` "to"), and each line ends like a finished statement, not
on a rising "open" note (it's read with a short sentence after it, which is then cut). Chatterbox runs locally; its output carries
Resemble AI's inaudible watermark.

## Presentation mode

```bash
$R/record-demo.sh setup hyperframes                       # once: HyperFrames + a headless Chrome (~130 MB)
$R/record-demo.sh <demo.json> --voice --audience exec --present   # the take, then its presentation cut
$R/record-demo.sh present <take.mp4>                      # or re-cut any finished take (~1 min)
```

For a meeting or a launch rather than a PR: [HyperFrames](https://github.com/heygen-com/hyperframes)
re-cuts the take as a 1920×1080 presentation. The first caption becomes the title card (`Name · tagline` →
title + subtitle). Each later caption gets a heading slide, then its stretch of the recording in a
browser-window card, with the caption bar cropped off and the card zoomed to where the app actually is.
The callouts become badges beside it, and together they make a highlights slide. The last caption is the
end card. Slides slide in over each other, and the take's own voice plays with its footage, so voice the
take first. The accent colour is the take's (`hud.accent`, else `callout.color`).

It writes `<take>-presentation.mp4` and the HyperFrames project `<take>-present/` (one `index.html` +
`assets/`). Edit that with the `/hyperframes` agent skills (`npx skills add heygen-com/hyperframes`) for
punch-ins, other transitions or a brand look, then re-render with
`~/.demo-recorder/hyperframes/node_modules/.bin/hyperframes render .` inside it. The plugin runs HyperFrames
with its telemetry off.

## Security notes

- Saved logins (`~/.demo-recorder/auth/*.json`, mode 600) **are** your sessions — treat them like passwords.
- `login --from` reads a temporary copy of your browser's cookie database and keeps only the domain you name.
- `forbid` is a safety net, not a sandbox — record against local or staging data, never production.
- The repo you record is never modified; worktrees, logs and data the agent creates live in `~/.demo-recorder`.

## License

MIT
