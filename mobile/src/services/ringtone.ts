import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
} from "expo-audio";
import { File, Paths } from "expo-file-system";

const SAMPLE_RATE = 16000;
const LOOP_DURATION_SEC = 2.6;

const BASE64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const trip = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64_CHARS[(trip >> 18) & 63];
    out += BASE64_CHARS[(trip >> 12) & 63];
    out += i + 1 < bytes.length ? BASE64_CHARS[(trip >> 6) & 63] : "=";
    out += i + 2 < bytes.length ? BASE64_CHARS[trip & 63] : "=";
  }
  return out;
}

/**
 * Generates a realistic, warm phone chime ringtone (2.6s loop WAV, ~83 KB)
 * inspired by modern iOS/Android melodic ringtones (clean bell-like arpeggio
 * followed by a natural pause between rings). Zero bundled assets required.
 */
function buildRingtoneWavBytes(): Uint8Array {
  const numSamples = Math.floor(SAMPLE_RATE * LOOP_DURATION_SEC);
  const pcm = new Int16Array(numSamples);

  // Warm bell-chime notes: [startSec, durationSec, freqHz, amplitude]
  const notes: Array<[number, number, number, number]> = [
    [0.02, 0.34, 659.25, 0.42], // E5
    [0.18, 0.34, 830.61, 0.42], // G#5
    [0.34, 0.38, 987.77, 0.45], // B5
    [0.52, 0.46, 1318.51, 0.48], // E6
    [0.74, 0.36, 987.77, 0.36], // B5
    [0.92, 0.52, 1108.73, 0.42], // C#6
    [1.16, 0.58, 987.77, 0.4], // B5
  ];

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / SAMPLE_RATE;
    let sample = 0;

    for (const [start, dur, freq, amp] of notes) {
      if (t < start || t > start + dur) continue;
      const localT = t - start;
      // Crisp 8ms attack + smooth bell exponential decay
      const attack = Math.min(1, localT / 0.008);
      const decay = Math.exp(-localT * 6.5);
      const env = attack * decay;
      // Fundamental + soft 2nd & 3rd bell harmonics
      const wave =
        Math.sin(2 * Math.PI * freq * localT) * 0.72 +
        Math.sin(2 * Math.PI * freq * 2 * localT) * 0.22 +
        Math.sin(2 * Math.PI * freq * 3 * localT) * 0.06;
      sample += wave * env * amp;
    }

    const clamped = Math.max(-0.95, Math.min(0.95, sample));
    pcm[i] = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
  }

  const wavBuffer = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(wavBuffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + pcm.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, pcm.length * 2, true);

  let off = 44;
  for (let i = 0; i < pcm.length; i += 1) {
    view.setInt16(off, pcm[i], true);
    off += 2;
  }

  return new Uint8Array(wavBuffer);
}

let cachedRingtoneUri: string | null = null;

function ensureRingtoneFileUri(): string {
  if (cachedRingtoneUri) return cachedRingtoneUri;
  const file = new File(Paths.cache, "saathcall-ringtone-v1.wav");
  if (!file.exists) {
    const wavBytes = buildRingtoneWavBytes();
    file.write(bytesToBase64(wavBytes), { encoding: "base64" });
  }
  cachedRingtoneUri = file.uri;
  return file.uri;
}

export interface ActiveRingtoneHandle {
  stop: () => void;
}

/**
 * Starts a loud, looping incoming-call ringtone on the phone speaker.
 * Call handle.stop() immediately when user accepts or declines the call.
 */
export async function startIncomingRingtone(): Promise<ActiveRingtoneHandle> {
  let stopped = false;
  let player: AudioPlayer | null = null;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (player) {
      try {
        player.pause();
        player.remove();
      } catch {
        // ignore
      }
      player = null;
    }
  };

  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      allowsRecording: false,
      shouldPlayInBackground: false,
    });
    if (stopped) return { stop };

    const uri = ensureRingtoneFileUri();
    const p = createAudioPlayer(uri);
    p.loop = true;
    p.volume = 1.0;
    if (stopped) {
      p.remove();
      return { stop };
    }
    player = p;
    p.play();
  } catch {
    // Graceful fallback if audio focus is temporarily unavailable
  }

  return { stop };
}
