const MODEL_BASE = 'https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@0.22.2/weights/';
const LOOK_AWAY_DELAY_MS = 400;   // Eyes not looking for this long → play video
const DETECT_INTERVAL_MS = 80;    // Check often so we react as soon as you look

// "Eyes looking at screen" = face visible + eyes open (forgiving for phone angles)
const EAR_THRESHOLD = 0.15;       // Eye aspect ratio below this = eyes closed (lenient)
const FRONTAL_RATIO_MIN = 0.4;    // Very forgiving: phone is often at an angle
const FRONTAL_RATIO_MAX = 2.2;

const webcamEl = document.getElementById('webcam');
const overlayEl = document.getElementById('overlay');
const statusEl = document.getElementById('status');
const videoSection = document.getElementById('videoSection');
const skeletonVideo = document.getElementById('skeletonVideo');

let lastEyesOnScreen = Date.now();
let isPlaying = false;
let stream = null;

function setStatus(text, state) {
  statusEl.textContent = text;
  statusEl.className = 'status' + (state ? ` ${state}` : '');
}

function playSkeleton() {
  if (isPlaying) return;
  isPlaying = true;
  videoSection.classList.add('playing');
  skeletonVideo.muted = false;
  skeletonVideo.play().catch(() => {});
  setStatus('Eyes not looking at screen', 'away');
}

function pauseSkeleton() {
  if (!isPlaying) return;
  isPlaying = false;
  videoSection.classList.remove('playing');
  skeletonVideo.pause();
  skeletonVideo.currentTime = 0;
  setStatus('Eyes looking at screen ✓', 'looking');
}

function centroid(points) {
  const n = points.length;
  let x = 0, y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return { x: x / n, y: y / n };
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Eye aspect ratio: low when eye is closed. */
function eyeAspectRatio(eyePoints) {
  if (eyePoints.length < 6) return 1;
  const [p0, p1, p2, p3, p4, p5] = eyePoints;
  const vertical1 = dist(p1, p5);
  const vertical2 = dist(p2, p4);
  const horizontal = dist(p0, p3);
  if (horizontal === 0) return 0;
  return (vertical1 + vertical2) / (2 * horizontal);
}

/** True if eyes are looking at the screen: we see your face and both eyes are open. */
function eyesLookingAtScreen(landmarks) {
  const leftEye = landmarks.getLeftEye();
  const rightEye = landmarks.getRightEye();
  if (!leftEye.length || !rightEye.length) return false;

  const leftEAR = eyeAspectRatio(leftEye);
  const rightEAR = eyeAspectRatio(rightEye);
  if (leftEAR < EAR_THRESHOLD || rightEAR < EAR_THRESHOLD) return false;

  // Optional: still require roughly frontal (so profile view = not looking)
  const nose = landmarks.getNose();
  if (nose.length) {
    const leftCenter = centroid(leftEye);
    const rightCenter = centroid(rightEye);
    const noseCenter = centroid(nose);
    const distLeft = dist(noseCenter, leftCenter);
    const distRight = dist(noseCenter, rightCenter);
    const ratio = distLeft / (distRight || 1e-6);
    if (ratio < FRONTAL_RATIO_MIN || ratio > FRONTAL_RATIO_MAX) return false;
  }

  return true;
}

async function detectFaceWithLandmarks() {
  if (!stream || webcamEl.readyState < 2) return null;
  try {
    const result = await faceapi
      .detectSingleFace(webcamEl, new faceapi.TinyFaceDetectorOptions({
        inputSize: 256,      // Slightly larger for better landmarks when at an angle
        scoreThreshold: 0.3  // Detect face sooner as you turn toward the camera
      }))
      .withFaceLandmarks(true);
    return result || null;
  } catch (e) {
    return null;
  }
}

function drawEyesOverlay(result, eyesOnScreen) {
  const w = webcamEl.videoWidth;
  const h = webcamEl.videoHeight;
  if (!w || !h) return;

  if (overlayEl.width !== w || overlayEl.height !== h) {
    overlayEl.width = w;
    overlayEl.height = h;
  }

  const ctx = overlayEl.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  if (!result || !result.landmarks) {
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillStyle = '#888';
    ctx.textAlign = 'center';
    ctx.fillText('Looking for eyes…', w / 2, 24);
    return;
  }

  const landmarks = result.landmarks;

  // Draw eye contours so you see "detecting eyes" in real time
  const leftEye = landmarks.getLeftEye();
  const rightEye = landmarks.getRightEye();
  const color = eyesOnScreen ? '#00ff00' : '#ff4444';
  const lineWidth = 2;

  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  if (leftEye.length >= 6) {
    ctx.moveTo(leftEye[0].x, leftEye[0].y);
    for (let i = 1; i < leftEye.length; i++) ctx.lineTo(leftEye[i].x, leftEye[i].y);
    ctx.closePath();
  }
  ctx.stroke();

  ctx.beginPath();
  if (rightEye.length >= 6) {
    ctx.moveTo(rightEye[0].x, rightEye[0].y);
    for (let i = 1; i < rightEye.length; i++) ctx.lineTo(rightEye[i].x, rightEye[i].y);
    ctx.closePath();
  }
  ctx.stroke();

  // Label: show that we're detecting eyes
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(eyesOnScreen ? 'Eyes looking at screen' : 'Eyes not looking at screen', w / 2, 24);
}

async function tick() {
  const result = await detectFaceWithLandmarks();
  const eyesLooking = result && result.landmarks && eyesLookingAtScreen(result.landmarks);
  const now = Date.now();

  drawEyesOverlay(result, eyesLooking);

  // Look at screen → pause. Look away for a moment → play.
  if (eyesLooking) {
    lastEyesOnScreen = now;
    pauseSkeleton();
  } else {
    const awayMs = now - lastEyesOnScreen;
    if (awayMs >= LOOK_AWAY_DELAY_MS) playSkeleton();
  }

  setTimeout(tick, DETECT_INTERVAL_MS);
}

async function startCamera() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: 640, height: 480 },
      audio: false
    });
    webcamEl.srcObject = stream;
    setStatus('Loading face detection…', '');
    await new Promise((resolve) => {
      webcamEl.onloadedmetadata = () => {
        webcamEl.play();
        resolve();
      };
    });
  } catch (err) {
    setStatus('Camera blocked or denied', 'away');
    document.getElementById('cameraHelp').classList.remove('hidden');
    console.error(err);
    return false;
  }
  return true;
}

async function init() {
  setStatus('Loading models…', '');
  try {
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_BASE),
      faceapi.nets.faceLandmark68TinyNet.loadFromUri(MODEL_BASE)
    ]);
  } catch (err) {
    setStatus('Failed to load face detection model. Try again or use HTTPS.', 'away');
    console.error(err);
    return;
  }

  const ok = await startCamera();
  if (!ok) return;

  document.getElementById('cameraHelp').classList.add('hidden');
  setStatus('Eyes looking at screen ✓', 'looking');
  tick();
}

document.getElementById('retryCamera').addEventListener('click', () => {
  document.getElementById('cameraHelp').classList.add('hidden');
  setStatus('Requesting camera…', '');
  startCamera().then((ok) => {
    if (ok) {
      document.getElementById('cameraHelp').classList.add('hidden');
      setStatus('Eyes looking at screen ✓', 'looking');
      tick();
    } else {
      document.getElementById('cameraHelp').classList.remove('hidden');
    }
  });
});

init();
