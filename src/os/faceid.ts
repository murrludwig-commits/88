/**
 * Face ID-like unlock for Aurora OS – runs completely on the iPad, nothing leaves the device.
 *
 * - Detection + 68 face landmarks + a 128-number face descriptor (@vladmandic/face-api, MIT).
 * - Enrolment stores ONLY the averaged descriptor (numbers) in IndexedDB – never a photo.
 * - Verification compares the live descriptor with the stored one (euclidean distance).
 *
 * Honest limitation: a normal front camera has no depth sensor, so this is a convenience
 * unlock and not as secure as Apple's Face ID (a photo might fool it). The PIN stays available.
 */
import { kvGet as get, kvSet as set, kvDel as del } from './accounts';

type FaceApi = typeof import('@vladmandic/face-api');
let api: FaceApi | null = null;
let loading: Promise<FaceApi> | null = null;

const KEY = 'aurora.faceid';
/** below this distance two descriptors are considered the same person (face-api default 0.6, we are stricter) */
/**
 * Maximum descriptor distance that counts as "same person". Measured with the test photos: the enrolled
 * person scores ~0.1, a different person ~0.50–0.55 (single frames dipped to 0.497). 0.5 was too close
 * to the other-person range, so the threshold is 0.42 AND two consecutive frames must match.
 */
export const MATCH_THRESHOLD = 0.42;
export const MATCH_FRAMES = 2;

export const faceIdSupported = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;

export function loadFaceModels(): Promise<FaceApi> {
  if (api) return Promise.resolve(api);
  loading ??= (async () => {
    const fa = await import('@vladmandic/face-api');
    const uri = './models/face';
    await tfOf(fa).ready();
    await Promise.all([fa.nets.tinyFaceDetector.loadFromUri(uri), fa.nets.faceLandmark68TinyNet.loadFromUri(uri), fa.nets.faceRecognitionNet.loadFromUri(uri)]);
    faceStats.backend = tfOf(fa).getBackend();
    api = fa;
    return fa;
  })();
  return loading;
}

export async function startCamera(video: HTMLVideoElement) {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  await video.play();
  return stream;
}

export function stopCamera(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((t) => t.stop());
}

export interface FaceSample {
  descriptor: Float32Array;
  /** face box relative to the video (0..1) – used to guide the user */
  box: { x: number; y: number; w: number; h: number };
  score: number;
}

/** Diagnostics for the setup screen: how many frames were analysed, how many had a face, which backend. */
export const faceStats = { frames: 0, faces: 0, darkFrames: 0, backend: '' };

let snap: HTMLCanvasElement | null = null;
/**
 * Copy the current video frame into a plain 2D canvas first. iOS Safari sometimes uploads <video>
 * frames to WebGL as black images, so detecting on the video directly finds nothing ("lädt ewig").
 */
function snapshot(video: HTMLVideoElement) {
  const w = 320;
  const h = Math.round((video.videoHeight / video.videoWidth) * w) || 240;
  snap ??= document.createElement('canvas');
  if (snap.width !== w || snap.height !== h) Object.assign(snap, { width: w, height: h });
  const g = snap.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(video, 0, 0, w, h);
  // a completely black frame means the camera is not delivering pictures yet
  const px = g.getImageData(w / 2 - 20, h / 2 - 20, 40, 40).data;
  let sum = 0;
  for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] + px[i + 2];
  return { canvas: snap, dark: sum / (px.length / 4) < 6 };
}

/** the TensorFlow.js functions face-api bundles (present at runtime, missing from its typings) */
type Tf = { ready(): Promise<void>; getBackend(): string; setBackend(name: string): Promise<boolean> };
const tfOf = (fa: FaceApi) => fa.tf as unknown as Tf;

let emptyStreak = 0;
let switched = false;

export async function sampleFace(video: HTMLVideoElement): Promise<FaceSample | null> {
  const fa = await loadFaceModels();
  if (!video.videoWidth || video.readyState < 2) return null;
  const { canvas, dark } = snapshot(video);
  faceStats.frames++;
  if (dark) {
    faceStats.darkFrames++;
    return null;
  }
  const tf = tfOf(fa);
  faceStats.backend = tf.getBackend();
  const task = fa.detectSingleFace(canvas, new fa.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.45 })).withFaceLandmarks(true).withFaceDescriptor();
  const r = await (async () => await task)().catch(() => undefined);
  if (!r) {
    // real pictures arrive but the GPU path never finds anything: fall back to the CPU once
    if (++emptyStreak >= 15 && !switched && tf.getBackend() !== 'cpu') {
      switched = true;
      await tf.setBackend('cpu');
      await tf.ready();
      faceStats.backend = 'cpu';
    }
    return null;
  }
  emptyStreak = 0;
  faceStats.faces++;
  const b = r.detection.box;
  return {
    descriptor: r.descriptor,
    box: { x: b.x / canvas.width, y: b.y / canvas.height, w: b.width / canvas.width, h: b.height / canvas.height },
    score: r.detection.score,
  };
}

export const distance = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
  return Math.sqrt(s);
};

export function averageDescriptor(samples: Float32Array[]) {
  const out = new Array<number>(samples[0].length).fill(0);
  for (const d of samples) for (let i = 0; i < d.length; i++) out[i] += d[i] / samples.length;
  return out;
}

export const saveFace = (descriptor: number[]) => set(KEY, descriptor);
export const loadFace = () => get<number[]>(KEY);
export const deleteFace = () => del(KEY);

export type FaceStatus = 'loading' | 'looking' | 'checking' | 'success' | 'fail' | 'error';

/**
 * Scan the camera for the enrolled face. Resolves true only when MATCH_FRAMES consecutive frames
 * are below MATCH_THRESHOLD. Used by the lock screen and by app protection.
 */
export async function verifyFace(video: HTMLVideoElement, opts: { timeoutMs?: number; isCancelled?: () => boolean; onStatus?: (s: FaceStatus) => void } = {}) {
  const stored = await loadFace();
  if (!stored) throw new Error('Face ID ist nicht eingerichtet');
  opts.onStatus?.('loading');
  await loadFaceModels();
  const stream = await startCamera(video);
  try {
    const until = Date.now() + (opts.timeoutMs ?? 6000);
    let streak = 0;
    while (!opts.isCancelled?.() && Date.now() < until) {
      const s = await sampleFace(video).catch(() => null);
      if (!s) {
        streak = 0;
        opts.onStatus?.('looking');
      } else {
        opts.onStatus?.('checking');
        streak = distance(s.descriptor, stored) < MATCH_THRESHOLD ? streak + 1 : 0;
        if (streak >= MATCH_FRAMES) return true;
      }
      await new Promise((r) => setTimeout(r, 120));
    }
    return false;
  } finally {
    stopCamera(stream);
  }
}

/**
 * Demo Face ID: plays a scan without camera and always "recognises". Used when real Face ID
 * is not available (no camera, not enrolled, claude.ai viewer) and the user left the demo on.
 */
export async function demoFaceScan(opts: { isCancelled?: () => boolean; onStatus?: (s: FaceStatus) => void } = {}) {
  opts.onStatus?.('checking');
  await new Promise((r) => setTimeout(r, 1300));
  return !opts.isCancelled?.();
}
