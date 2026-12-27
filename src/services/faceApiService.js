import * as faceapi from '@vladmandic/face-api';

// Lightweight CDN model host so the project stays small and fast on mobile/StackBlitz
export const MODEL_URL = 'https://cdn.jsdelivr.net/gh/vladmandic/face-api/model/';

// Lower = stricter matching, higher = more lenient. 0.55 works well for webcam lighting.
export const MATCH_THRESHOLD = 0.55;

let modelLoadPromise = null;
let modelsLoaded = false;

/**
 * Loads TinyFaceDetector, FaceLandmark68Net, and FaceRecognitionNet once per session.
 */
export function loadFaceModels() {
  if (modelsLoaded) {
    return Promise.resolve(true);
  }

  if (!modelLoadPromise) {
    modelLoadPromise = Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ])
      .then(() => {
        modelsLoaded = true;
        return true;
      })
      .catch((error) => {
        // Reset promise so the user can retry if CDN temporarily failed
        modelLoadPromise = null;
        throw new Error(
          `Could not load face recognition models from CDN. Please check your internet connection. (${error?.message || 'Unknown error'})`
        );
      });
  }

  return modelLoadPromise;
}

export function areModelsLoaded() {
  return modelsLoaded;
}

const detectorOptions = new faceapi.TinyFaceDetectorOptions({
  inputSize: 320,
  scoreThreshold: 0.5,
});

/**
 * Detects a single face from a live <video> element and returns its 128-number descriptor array.
 */
export async function detectSingleFaceDescriptor(videoEl) {
  if (!videoEl || videoEl.readyState < 2) return null;

  const detection = await faceapi
    .detectSingleFace(videoEl, detectorOptions)
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detection) return null;

  return {
    descriptor: Array.from(detection.descriptor),
    box: detection.detection.box,
    score: detection.detection.score,
  };
}

/**
 * Detects all visible faces in a live <video> element with their 128-number descriptors.
 */
export async function detectAllFacesWithDescriptors(videoEl) {
  if (!videoEl || videoEl.readyState < 2) return [];

  const detections = await faceapi
    .detectAllFaces(videoEl, detectorOptions)
    .withFaceLandmarks()
    .withFaceDescriptors();

  return detections.map((det) => ({
    descriptor: det.descriptor, // Float32Array used directly by FaceMatcher
    box: det.detection.box,
    score: det.detection.score,
  }));
}

/**
 * Creates a FaceMatcher from all students that have a valid 128-element descriptor.
 */
export function buildFaceMatcher(students, threshold = MATCH_THRESHOLD) {
  const labeledDescriptors = students
    .filter(
      (student) =>
        Array.isArray(student.faceDescriptor) && student.faceDescriptor.length === 128
    )
    .map(
      (student) =>
        new faceapi.LabeledFaceDescriptors(student.id, [
          new Float32Array(student.faceDescriptor),
        ])
    );

  if (labeledDescriptors.length === 0) {
    return null;
  }

  return new faceapi.FaceMatcher(labeledDescriptors, threshold);
}

/**
 * Draws bounding boxes and readable labels on an overlay <canvas>.
 * Coordinates are mirrored horizontally to match the selfie-mirrored <video> preview,
 * while text stays un-mirrored so names are easy to read.
 */
export function drawFaceOverlay(canvasEl, videoEl, items) {
  if (!canvasEl || !videoEl) return;

  const width = videoEl.videoWidth;
  const height = videoEl.videoHeight;
  if (!width || !height) return;

  if (canvasEl.width !== width || canvasEl.height !== height) {
    canvasEl.width = width;
    canvasEl.height = height;
  }

  const ctx = canvasEl.getContext('2d');
  ctx.clearRect(0, 0, width, height);

  items.forEach(({ box, label, color = '#4f46e5' }) => {
    const mirroredX = width - box.x - box.width;

    // Bounding box
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, Math.round(width / 200));
    ctx.strokeRect(mirroredX, box.y, box.width, box.height);

    // Label pill
    if (label) {
      const fontSize = Math.max(13, Math.round(width / 38));
      ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
      const textWidth = ctx.measureText(label).width;
      const paddingX = 8;
      const pillHeight = fontSize + 10;
      const pillWidth = textWidth + paddingX * 2;
      const pillX = Math.max(0, Math.min(mirroredX, width - pillWidth));
      const pillY = Math.max(0, box.y - pillHeight - 4);

      ctx.fillStyle = color;
      ctx.fillRect(pillX, pillY, pillWidth, pillHeight);

      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, pillX + paddingX, pillY + pillHeight / 2);
    }
  });
}

export function clearFaceOverlay(canvasEl) {
  if (!canvasEl) return;
  const ctx = canvasEl.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
  }
}
