# Crystal Page Capture

A Chrome extension that captures the full content of a page, including areas that scroll on their own, while fixed and sticky parts appear only once. You can edit the result and export it.

Ordinary full-page screenshot tools often miss content inside inner scroll panels, such as dashboards, chat windows and sidebars. This extension finds those areas and lets you choose which ones to capture.

## Features

**Capture**
- Detects scrollable areas and highlights them so you can choose
- Keeps fixed headers, footers and sidebars from repeating down the image
- Re-renders the page at higher pixel density for sharper text, with a fallback to native resolution
- Shows progress in a separate window, so the controls never appear in the screenshot
- Stop early and keep what was captured, or cancel
- Restores your scroll position afterwards

**Edit**
- Crop, erase text, colour box and pixelate
- Select and remove an element or area
- Pen, highlighter, shapes, numbered markers and text
- Undo and zoom

**Export**
- Copy to clipboard
- Download as PNG or PDF

## Install

Requires Chrome 123 or later.

1. Download this repository (**Code > Download ZIP**) and extract it, or clone it.
2. Open `chrome://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select the `ext` folder.

## Use

1. Open the page and click the extension icon.
2. Click the highlighted areas to include or exclude them.
3. Click **Capture** or press **Enter**.
4. Leave the tab alone while it captures. Press **Esc** to stop and keep the result.
5. Edit and export in the preview tab.

## Editor shortcuts

| Key | Tool | Key | Tool |
|---|---|---|---|
| C | Crop | P | Pen |
| E | Erase text | H | Highlighter |
| B | Colour box | S | Shapes |
| X | Pixelate | N | Numbered marker |
| R | Select and remove | T | Text |
| Ctrl+Z | Undo | 0 | Fit to window |

## Permissions

| Permission | Why it is needed |
|---|---|
| `activeTab` | Access the current tab only after you click the icon |
| `scripting` | Find scroll areas and scroll them during capture |
| `debugger` | Render the page at higher resolution for sharp capture |

Chrome shows a debugging notice while sharp capture is running. This is expected.

## Limitations

- Browser and system pages such as `chrome://` cannot be captured.
- Very long pages may be cut off or scaled down because of frame and canvas size limits.
- Content that changes or loads while scrolling may not stitch cleanly.

## Project structure

```
ext/
  manifest.json    Extension configuration
  background.js    Capture loop and image stitching
  content.js       Area detection, picker and scrolling
  control.html/js  Progress window
  editor.html/js   Preview, editing and export
```
