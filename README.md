# FlowTree

A fast, minimalist, local-first personal outliner inspired by Workflowy. Zero build step, zero external dependencies, and ready to host free on **GitHub Pages**.

## Features

- **Infinite nested bullets** with subtle guide lines and Workflowy-style halo rings on collapsed parent bullets
- **Zoom into any bullet** by clicking its dot (or `⌘/Ctrl + ]`) with clickable breadcrumb navigation
- **Keyboard-first editing** — split with `Enter`, indent/outdent with `Tab` / `Shift+Tab`, reorder with `Alt+Shift+↑/↓`, notes with `Shift+Enter`, complete with `⌘/Ctrl+Enter`, delete/merge with `Backspace`, and full Undo/Redo (`⌘/Ctrl+Z`)
- **Drag and drop** any bullet dot to reorder or nest items under another bullet, or use **`⋯` → Move to…** (or **`⌘K` → Move bullet / page to…**) to search and move any item & its nested children directly into any other node across your outline (works in both Outline and Table layouts, plus mobile)
- **Multi-Select & Bulk Actions** — `⌘/Ctrl+Click` or `Shift+Click` bullet dots (or use `⋯` → **Select**) to select multiple bullets at once and **Delete**, **Complete**, or **Move to…** together in one step (with single-step `⌘Z` Undo)
- **Rich inline formatting** — clickable `#tags`, `@mentions`, URLs, `**bold**`, `*italic*`, `` `code` ``, and `~~strikethrough~~` (safely rendered without HTML injection)
- **`[[Wiki-Links]]` & Backlinks** — type `[[` for typo-tolerant fuzzy suggestions across existing nodes & previously referenced concepts (preventing duplicate spellings); click any link to jump to or auto-create a blank concept node under `Concepts`, and view **Linked references** & **Unlinked mentions** at the bottom of any zoomed node
- **Daily Journal (`Today` / `⌘/Ctrl+D`)** — one click creates or opens `Journal › YYYY-MM-DD (Day)`
- **Slash Commands (`/`)** — quick-insert `/today`, `/date`, `/tomorrow`, `/time`, `/concept`, `/note`, `/done`, or `/star`
- **Due Dates & Upcoming** — type `@YYYY-MM-DD` (or `//YYYY-MM-DD`) for color-coded Overdue / Today / Upcoming badges and a live **Upcoming** sidebar list
- **Collapsed Count & Progress Pills** — subtle `4` or `2/5` pills next to collapsed parent bullets
- **Smart Wrap** — select text and press `*`, `` ` ``, `~`, `[`, `(`, or `"` to wrap it
- **Smart Multi-Line Paste & Named Links** — paste bulleted lists to create nested FlowTree bullets automatically, paste a URL over selected text to create `[Label](url)`, and display Drive/PDF links as tidy attachment chips
- **Recent Pages, People / `@Mentions` Sidebar & Typo-Tolerant `#tag` / `@mention` Autocomplete** — quick-jump to your last 5 visited pages and get fuzzy suggestions (with *"Similar"* warnings and *"Create new"* option) as you type `#` or `@` in Outline or Table view so duplicate spellings don't pile up
- **Reading Density Toggle (`Aa`)** — cycle between `Compact`, `Default`, and `Comfortable` layouts
- **Inline Tables** — paste tabular data directly from Excel, Google Sheets, Notion, CSV, or Markdown pipe tables into any bullet or note (or type `/table`) to insert a real, directly editable inline table with `+ Row`, `+ Col`, `Copy`, `Raw`, and `Delete` controls; works seamlessly with Undo/Redo, GitHub Sync, PDF export, and page sharing
- **Quick Capture (`⇧⌘Space` or floating `+`)** — capture fleeting thoughts straight to `Today`, `Inbox`, or the current page without losing your place
- **Interactive Concept Graph & Local Sub-Graph (`Graph` / `⌘G`)** — live force-directed map with collision avoidance, non-overlapping pill labels, auto fit-to-view, spacing slider, and a **`This page` / `All notes`** toggle so you can focus strictly on the current page's structure, links, and 0–2 hop neighbors without clutter
- **Focus / Zen Mode (`⇧⌘F`)**, **Browser Back/Forward & Bookmarkable Links (`#node=id`)**, **Copy link to bullet**, **Offline Service Worker (`sw.js`)**, and **Clean Print / PDF Styling**
- **Instant search & tag filtering** with match highlighting and ancestor context preserved
- **Quick Jump / Command Palette** (`⌘/Ctrl+K`) to jump to any bullet or run workspace commands
- **Starred pins & live `#tags` sidebar**
- **System / Light / Dark themes**
- **Import & Export** — JSON (full backup), **OPML** (compatible with Workflowy, Dynalist, Logseq), Markdown, and **PDF** (in either Outline or Table layout, current view or full outline)
- **Outline & Table Layout Toggle** — switch seamlessly between classic nested bullets and a structured table view with Item, Note, Tags, Due date, Status, and inline editing
- **Private Page / Subtree Sharing** — create an **ultra-short `#g=...` link** (via an isolated unlisted GitHub Gist, updatable & revocable), a **compact offline `#s=...` link** (no setup needed), or a self-contained standalone HTML file containing **only** the selected page and its nested bullets (zero access to any other pages, settings, or sync data; recipients get Outline/Table views, inline tables, search, PDF export, and optional copy-to-FlowTree)
- **Optional GitHub Gist Sync** — sync across devices via a private GitHub Gist using your own Personal Access Token (`gist` scope), stored strictly in your browser's `localStorage`
- **Mobile-friendly PWA** with a sticky touch toolbar for indent, outdent, move, note, complete, zoom, and delete

## Run Locally

Because FlowTree uses native ES modules with zero build step, serve the folder over HTTP:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Host on GitHub Pages

1. Create a new repository on GitHub (e.g., `flowtree`).
2. Push these files to the `main` branch:
   ```bash
   git init
   git add .
   git commit -m "Initial FlowTree app"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
3. In your GitHub repo, go to **Settings → Pages**.
4. Under **Build and deployment → Source**, select **GitHub Actions** (the included `.github/workflows/deploy.yml` handles deployment automatically), **or** choose **Deploy from a branch** → `main` → `/ (root)`.
5. Your app will be live at `https://<your-username>.github.io/<your-repo>/`.

## Optional: Cross-Device Sync via Private GitHub Gist (100% Free)

No paid GitHub plan is needed — private Gists are free for every GitHub account.

1. In FlowTree, open **GitHub Sync** in the sidebar.
2. Click **Open GitHub token page ↗** (it pre-selects only the **`gist`** scope) and generate a free token.
3. Paste your token into FlowTree, leave **Gist ID** blank, and click **Sync now**. FlowTree creates a **private** Gist and automatically syncs your notes (auto-pulls on open/focus/reconnect, smart-merges edits from both devices, and auto-pushes after changes).
4. To connect your second computer or phone, click **Copy setup link for another device** and open that link there. Treat the link like a password and delete it after opening — FlowTree immediately stores it locally and scrubs the `#sync=` hash from the address bar.

> **Privacy note:** Your token is saved only in your browser's `localStorage` and is sent directly from your browser to `api.github.com`. The `#sync=` fragment in the setup link is never sent to GitHub Pages servers.

## Migrating from Workflowy

1. In Workflowy, open the menu (`⋯`) → **Export all** → **OPML**.
2. In FlowTree, click **Import / Export** in the sidebar and choose the downloaded `.opml` file.

## Keyboard Shortcuts

| Action | Shortcut |
| --- | --- |
| New sibling / split line | `Enter` |
| Add / edit note | `Shift + Enter` |
| Indent / outdent | `Tab` / `Shift + Tab` |
| Move item up / down | `Alt + Shift + ↑ / ↓` |
| Toggle complete | `⌘/Ctrl + Enter` |
| Delete empty / merge with previous | `Backspace` |
| Undo / Redo | `⌘/Ctrl + Z` / `Shift + ⌘/Ctrl + Z` |
| Navigate between bullets | `↑` / `↓` |
| Zoom in / out | `⌘/Ctrl + ]` / `⌘/Ctrl + [` |
| Collapse / expand | `⌘/Ctrl + .` |
| Quick jump & commands | `⌘/Ctrl + K` |
| Search | `⌘/Ctrl + F` or `/` |
| Toggle sidebar | `⌘/Ctrl + \` |
| Shortcuts help | `?` |
