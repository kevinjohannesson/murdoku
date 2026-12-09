# Murdoku sketch board

A small web app for working through Murdoku puzzles from the printed books on a phone or tablet.

1. Take a photo of a puzzle page and drag four dots onto the corners of the grid. The app straightens the photo.
2. Set the number of rows and columns, a name, and the people in the puzzle.
3. Tap squares to place a person (their initials), mark an X, or erase. Undo and redo are there, and everything saves automatically on the device.

Puzzles are stored in the browser (IndexedDB) on the device itself. Nothing is uploaded.

## Development

No build step: it's plain HTML, CSS and JavaScript modules.

```sh
npm start   # serves the app on http://localhost:5173
npm test    # unit tests for the board logic and perspective math
```

Pushing to `main` deploys to GitHub Pages via `.github/workflows/pages.yml`.
