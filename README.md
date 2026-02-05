# Skeleton Look-Away Detector

A small web app that **plays a video of a skeleton banging on a shield** whenever you **look away** from the screen. It uses your webcam and face detection to tell when you're not looking at the screen.

## How it works

- Your webcam runs in the page.
- Face detection runs in the background. If **no face** is detected for about **2 seconds**, the app assumes you looked away.
- When you "look away," the skeleton video starts (and loops). When your face is detected again, the video pauses.

## Setup

### 1. Add your skeleton video

Put a video file of a skeleton banging on a shield in this folder and name it:

- **`skeleton-shield.mp4`**

Or use another name and update the `<source src="...">` in `index.html` to match.

### 2. Run a local server

The camera and video only work over **HTTP/HTTPS**, not when opening the HTML file directly. From this folder, run one of:

```bash
# Node (if you have npx)
npx serve .

# Python 3
python3 -m http.server 8000
```

Then open:

- **http://localhost:3000** (serve) or  
- **http://localhost:8000** (Python)

in your browser.

### 3. Allow camera access

When the page asks for camera permission, click **Allow**. The app will then start detecting your face and controlling the skeleton video when you look away.

## Files

| File            | Purpose                          |
|-----------------|----------------------------------|
| `index.html`    | Page structure, webcam + video  |
| `style.css`     | Layout and styling               |
| `app.js`        | Face detection and video logic   |
| `skeleton-shield.mp4` | Your skeleton video (you add this) |

## Tweaks

- **Look-away delay:** In `app.js`, change `LOOK_AWAY_DELAY_MS` (default 2000 ms).
- **Detection speed:** Change `DETECT_INTERVAL_MS` (default 150 ms). Smaller = more responsive, more CPU.
