# the reader

**A quiet shelf for every book.**

the reader is a browser-based PDF library and reading room. Add your own books, find them on a walkable 3D almari, bring one to the reading desk, and pick up where you left off.

## Features

- **A walkable 3D library:** Browse the room, pick up books, move them between shelves, and switch to a simple book list if 3D graphics are unavailable.
- **Your personal PDF shelf:** Add multiple PDFs, search and sort your library, mark favourites, rename books, and remove or undo a removal.
- **A focused reading experience:** Read one page or a two-page spread, fit pages to the window, zoom in, and choose Studio, Light, Sepia, or Dark themes.
- **Pick up where you left off:** Reading progress, saved pages, and reader preferences are remembered in your browser.
- **Find your place:** Navigate by page, use a PDF's table of contents when available, or save pages for later.
- **Read aloud:** Use your browser's speech voices for English and Marathi text, with Hindi voices as a fallback for Devanagari text. Adjust the speed and start narration from a line on the page.
- **Keyboard and touch controls:** Turn pages with the keyboard, swipe or tap through a book, and use the on-screen controls on smaller screens.

## Get started

You need [Node.js](https://nodejs.org/) 20 or newer and npm.

```bash
# Install the project dependencies
npm ci

# Start the local development server
npm run dev
```

Vite prints the local address in the terminal and opens it in your browser. Select **Add PDF** (or drop PDF files onto the app) to add books to your library.

## Reader controls

| Key | Action |
| --- | --- |
| `←` / `→`, `Space` | Turn pages |
| `Home` / `End` | Go to the first / last page |
| `G` | Open page navigation |
| `+` / `-` / `0` | Zoom in / out / reset zoom |
| `V` | Cycle page layouts |
| `T` | Cycle reading themes |
| `B` | Save or unsave the current page |
| `F` | Toggle full screen |
| `M` / `Esc` | Open the menu / close it |

Keyboard shortcuts are disabled while typing in an input.

## Privacy and browser support

PDF files and the library stay in the current browser: book files and covers are stored in IndexedDB, while reading progress and preferences use local storage. The app does not upload your books to a server. Clearing this site's browser data can permanently remove the library, so keep your original PDF files.

The 3D room requires browser support for WebGL; when it is unavailable, the app provides a list-based library. Read-aloud depends on the browser's Web Speech API and voices installed on the device. Available voices and their language quality vary by browser and operating system.

## Build

```bash
# Create the production site in dist/
npm run build

# Preview the production build locally
npm run preview
```

The generated `dist/` directory can be deployed to a static web host. The site must be served over HTTP(S); opening the HTML file directly may not work correctly.

## Animated logo

A standalone SVG version of the opening logo animation is included at [`SVG/the-reader-logo-animation.svg`](SVG/the-reader-logo-animation.svg). It contains its own vector artwork and animation, so it can be previewed in a browser or embedded as an image.

## Built with

- React
- Vite
- Three.js
- PDF.js
- Tailwind CSS
- Lucide
