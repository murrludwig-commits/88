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
import { get, set, del } from 'idb-keyval';

type FaceApi = typeof import('@vladmandic/face-api');
let api: FaceApi | null = null;
let loading: Promise<FaceApi> | null = null;

const KEY = 'aurora.faceid';
/** below this distance two descriptors are considered the same person (face-api default 0.6, we are stricter) */
export const MATCH_THRESHOLD = 0.5;

export const faceIdSupported = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;

export function loadFaceModels(): Promise<FaceApi> {
  if (api) return Promise.resolve(api);
  loading ??= (async () => {
    const fa = await import('@vladmandic/face-api');
    const uri = './models/face';
    await Promise.all([fa.nets.tinyFaceDetector.loadFromUri(uri), fa.nets.faceLandmark68TinyNet.loadFromUri(uri), fa.nets.faceRecognitionNet.loadFromUri(uri)]);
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

export async function sampleFace(video: HTMLVideoElement): Promise<FaceSample | null> {
  const fa = await loadFaceModels();
  if (!video.videoWidth) return null;
  const r = await fa
    .detectSingleFace(video, new fa.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 }))
    .withFaceLandmarks(true)
    .withFaceDescriptor();
  if (!r) return null;
  const b = r.detection.box;
  return {
    descriptor: r.descriptor,
    box: { x: b.x / video.videoWidth, y: b.y / video.videoHeight, w: b.width / video.videoWidth, h: b.height / video.videoHeight },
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
