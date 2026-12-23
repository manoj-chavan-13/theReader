
# The Reader

<p align="center">
  <strong>A quiet shelf for every book.</strong>
</p>

<p align="center">
  A browser-based PDF library and immersive 3D reading experience.<br>
  Organize your personal collection, explore a virtual bookshelf, and enjoy a focused reading space — all from your browser.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-2026-61DAFB?logo=react&logoColor=black" alt="React">
  <img src="https://img.shields.io/badge/Vite-Fast%20Builds-646CFF?logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/Three.js-3D%20Experience-black?logo=threedotjs" alt="Three.js">
  <img src="https://img.shields.io/badge/PDF.js-PDF%20Rendering-red" alt="PDF.js">
  <img src="https://img.shields.io/badge/License-MIT-green" alt="MIT License">
</p>

---

## Overview

**The Reader** is a personal PDF library designed to make digital reading feel more like visiting a physical library.

Instead of presenting documents as a simple list of files, the application creates an interactive 3D library where readers can explore bookshelves, pick up books, and bring them to a dedicated reading desk.

It combines an immersive browsing experience with practical PDF reading tools, local storage, and accessibility features.

Your library stays in your browser. Your books remain yours.

## Preview

<p align="center">
  <img src="https://github.com/user-attachments/assets/e5976bab-6808-4d30-b651-c96659ec4096" alt="The Reader main application interface" width="100%">
</p>

<p align="center">
  <em>A personal digital library designed for a more immersive reading experience.</em>
</p>

## Screenshots

Explore the different parts of the reading experience.

<table>
  <tr>
    <td width="50%">
      <img src="https://github.com/user-attachments/assets/9997f080-f926-4d28-b5ec-6eab7e6c94a1" alt="The Reader library interface" width="100%">
      <p align="center"><strong>01. Personal Library</strong></p>
    </td>
    <td width="50%">
      <img src="https://github.com/user-attachments/assets/812db8af-7086-4fa6-af12-4d0873f655ce" alt="The Reader interactive library" width="100%">
      <p align="center"><strong>02. Interactive Experience</strong></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="https://github.com/user-attachments/assets/b4ce3d29-ae21-4ac6-93db-bd3e757c9f63" alt="The Reader reading interface" width="100%">
      <p align="center"><strong>03. Reading Space</strong></p>
    </td>
    <td width="50%">
      <img src="https://github.com/user-attachments/assets/3cf63d82-83c2-40a9-be4e-de44b410a0f7" alt="The Reader reading features" width="100%">
      <p align="center"><strong>04. Reading Features</strong></p>
    </td>
  </tr>
  <tr>
    <img width="1920" height="1080" alt="the-reader-desktop-16x9" src="https://github.com/user-attachments/assets/befd2f5b-96c7-4c66-b780-2ace5188a90d" />
  </tr>
</table>

## Demo

Experience the application in action.

**Coming soon — interactive product walkthrough.**

## Features

### Immersive 3D Library

- Explore an interactive, walkable 3D library.
- Pick up books and move them between shelves.
- Navigate the library using intuitive controls.
- Switch to a list-based library when WebGL is unavailable.

### Personal PDF Management

- Import multiple PDF documents.
- Drag and drop files into the library.
- Search, sort, and organize your collection.
- Mark books as favourites.
- Rename and remove books.
- Undo book removal.

### Focused PDF Reading

- Single-page and two-page spread layouts.
- Fit pages to the available window.
- Zoom in, zoom out, and reset zoom.
- Studio, Light, Sepia, and Dark reading themes.
- Navigate directly to a specific page.
- Access the PDF table of contents when available.

### Reading Progress & Bookmarks

- Automatically remember reading progress.
- Resume from the last-read page.
- Save specific pages for later.
- Remember reader preferences in the browser.

### Read Aloud

- Browser-based text-to-speech functionality.
- Support for English and Marathi voices.
- Hindi voice fallback for Devanagari text.
- Adjustable narration speed.
- Start narration from a selected line.

### Responsive Controls

- Keyboard shortcuts for common actions.
- Touch-friendly page navigation.
- Swipe and tap interactions.
- On-screen controls for smaller screens.

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `←` / `→` | Turn pages |
| `Space` | Turn pages |
| `Home` / `End` | First / Last page |
| `G` | Open page navigation |
| `+` / `-` | Zoom in / out |
| `0` | Reset zoom |
| `V` | Cycle page layouts |
| `T` | Cycle reading themes |
| `B` | Bookmark current page |
| `F` | Toggle fullscreen |
| `M` | Open menu |
| `Esc` | Close menu |

*Keyboard shortcuts are automatically disabled while typing in an input field.*

## Getting Started

### Prerequisites

Make sure you have the following installed:

- [Node.js](https://nodejs.org/) 20 or newer
- npm
- A modern web browser

### Installation

**1. Clone the repository**

```bash
git clone https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
```

**2. Navigate to the project directory**

```bash
cd YOUR_REPOSITORY
```

**3. Install dependencies**

```bash
npm ci
```

**4. Start the development server**

```bash
npm run dev
```

**5. Open the application**

Vite will display the local development URL in your terminal. Open it in your browser.

Select **Add PDF** or drag and drop your PDF files to start building your library.

## Production Build

Create an optimized production build:

```bash
npm run build
```

Preview the production build locally:

```bash
npm run preview
```

The generated `dist/` directory can be deployed to a static hosting platform.

The application must be served over HTTP or HTTPS. Opening the HTML file directly is not supported.

## Technology Stack

| Technology | Purpose |
| :--- | :--- |
| React | Component-based user interface |
| Vite | Development server and build tooling |
| Three.js | Interactive 3D library environment |
| PDF.js | PDF rendering and document handling |
| Tailwind CSS | Styling and responsive layouts |
| Lucide | Interface icons |
| IndexedDB | Local PDF files and covers |
| Local Storage | Reading progress and preferences |
| Web Speech API | Text-to-speech functionality |

## Privacy & Data Storage

Privacy is an important part of **The Reader**.

The application is designed to keep your personal library on your own device.

- PDF files and book covers are stored in browser IndexedDB.
- Reading progress and preferences are stored in local storage.
- No PDF files are uploaded to an application server.
- Your library remains available in the same browser.

**Important:** Clearing browser site data can permanently delete your locally stored library and reading progress. Keep backup copies of your original PDF documents.

## Browser Compatibility

- The 3D library requires WebGL support.
- A list-based library is available when WebGL is unavailable.
- Read-aloud functionality depends on the browser's Web Speech API and installed language voices.
- Voice availability and quality vary across browsers and operating systems.

## Project Philosophy

Digital reading does not have to feel like managing files.

**The Reader** explores a different approach: combining the familiarity of a physical bookshelf with the convenience of a modern digital reader.

A personal space for your books, your reading habits, and your next chapter.

## Animated Logo

A standalone SVG version of the opening logo animation is included at [`SVG/the-reader-logo-animation.svg`](SVG/the-reader-logo-animation.svg). It contains its own vector artwork and animation, so it can be previewed in a browser or embedded as an image.

---

<p align="center">
  <strong>The Reader</strong><br>
  A quiet shelf for every book.
</p>
