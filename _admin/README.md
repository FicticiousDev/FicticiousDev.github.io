# Project editor (local only)

This folder is never published: GitHub Pages' Jekyll build skips folders that start with `_`.

## Run it

From the repo folder, in PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File _admin\serve.ps1
```

This opens `http://localhost:8080/_admin/` (the site itself is at `http://localhost:8080/`). If another program already uses port 8080 (for example a VS Code live-server extension), the script picks the next free port and prints it. Press Ctrl+C in that window to stop it.

## Use it

- Pick a project on the left, or press **+ New**. Drag the list (or use Alt + ↑/↓) to change the order on the site.
- **Status** decides the section: Released and Jam go under *Playable now*, In progress and Design under *In development*, and Paused and Shelved in *Archive*.
- **Screenshots**: drop or choose images. They're resized to 1600px and converted to WebP. Drag or use the arrows to reorder, **Background** picks the image used on cards and the stage, and ✕ removes one.
- Nothing touches disk until you press **Save** (or Ctrl+S). Save writes `data/projects.json` and the images in `images/projects/<id>/`, deletes images you removed, and keeps a backup at `data/projects.json.bak` (git-ignored).
- Publish by committing and pushing:

```powershell
git add -A
git commit -m "Update projects"
git push
```

## Safety

The server only listens on localhost. Its write endpoints only accept requests from its own `http://localhost:<port>` origin that carry a per-session token, and they can only write `data/projects.json` or images under `images/projects/`.
