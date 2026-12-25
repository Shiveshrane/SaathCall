#!/usr/bin/env node
/**
 * Minimal 4-call smoke test for all 4 Sarvam AI endpoints in SaathCall:
 *   1. POST /api/tts   (bulbul:v4-flash)
 *   2. POST /api/stt   (saaras:v4 codemix — feeds the MP3 generated in step 1!)
 *   3. POST /api/prism (sarvam-prism on /v2/systemone)
 *   4. POST /api/chat  (sarvam-105b-conversations)
 *
 * Usage:
 *   node scripts/smoke-test-sarvam.mjs http://localhost:3000
 *   node scripts/smoke-test-sarvam.mjs https://saath-call.vercel.app
 */

const baseUrl = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const testLine =
  "Haan Papa, woh blue file bag mein hai, main das minute mein pahunch rahi hoon.";
const catchphrases = ["blue file bag mein hai", "chai thandi ho rahi hai"];

function ms(start) {
  return `${Date.now() - start}ms`;
}

async function main() {
  console.log(`\nSaathCall 4-Model Sarvam Smoke Test -> ${baseUrl}\n`);
  let passed = 0;

  // 1. TTS (bulbul:v4-flash)
  let audioBuffer = null;
  {
    const t0 = Date.now();
    const res = await fetch(`${baseUrl}/api/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: testLine,
        languageCode: "hi-IN",
        voiceGender: "female",
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.audioBase64) {
      audioBuffer = Buffer.from(data.audioBase64, "base64");
      passed += 1;
      console.log(
        `[PASS] 1/4 TTS (bulbul:v4-flash)     ${ms(t0)} | speaker=${data.speakerUsed} | bytes=${audioBuffer.length}`,
      );
    } else {
      console.log(
        `[FAIL] 1/4 TTS (bulbul:v4-flash)     ${ms(t0)} | HTTP ${res.status} | ${JSON.stringify(data)}`,
      );
    }
  }

  // 2. STT (saaras:v4 codemix)
  let transcript = testLine;
  if (audioBuffer) {
    const t0 = Date.now();
    const form = new FormData();
    form.append(
      "file",
      new Blob([audioBuffer], { type: "audio/mpeg" }),
      "smoke.mp3",
    );
    form.append("languageCode", "hi-IN");

    const res = await fetch(`${baseUrl}/api/stt`, {
      method: "POST",
      body: form,
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.transcript) {
      transcript = data.transcript;
      passed += 1;
      console.log(
        `[PASS] 2/4 STT (saaras:v4 codemix)   ${ms(t0)} | transcript="${transcript}"`,
      );
    } else {
      console.log(
        `[FAIL] 2/4 STT (saaras:v4 codemix)   ${ms(t0)} | HTTP ${res.status} | ${JSON.stringify(data)}`,
      );
    }
  } else {
    console.log(`[SKIP] 2/4 STT (saaras:v4 codemix)   skipped because TTS failed`);
  }

  // 3. Prism (sarvam-prism on /v2/systemone)
  {
    const t0 = Date.now();
    const res = await fetch(`${baseUrl}/api/prism`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transcript,
        catchphrases,
        riderName: "Ananya",
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.score) {
      passed += 1;
      console.log(
        `[PASS] 3/4 Prism (sarvam-prism)      ${ms(t0)} | triggered=${data.triggered} | phrase=${Math.round(
          data.score.safePhraseTriggered * 100,
        )}% | distress=${Math.round(
          data.score.distressProbability * 100,
        )}% | urgency=${data.score.urgencyLevel}/10`,
      );
    } else {
      console.log(
        `[FAIL] 3/4 Prism (sarvam-prism)      ${ms(t0)} | HTTP ${res.status} | ${JSON.stringify(data)}`,
      );
    }
  }

  // 4. Chat (sarvam-105b-conversations)
  {
    const t0 = Date.now();
    const res = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "decoy_turn",
        riderName: "Ananya",
        persona: {
          displayName: "Papa",
          relationLabel: "Father",
          language: "hi-IN",
          covertReassuranceLine:
            "Theek hai beta, maine live location dekh liya hai, main gate par hi khada hoon.",
        },
        turns: [],
        latestUserTranscript: transcript,
        covertSosActive: true,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.reply) {
      passed += 1;
      console.log(
        `[PASS] 4/4 Chat (sarvam-105b)        ${ms(t0)} | reply="${data.reply}"`,
      );
    } else {
      console.log(
        `[FAIL] 4/4 Chat (sarvam-105b)        ${ms(t0)} | HTTP ${res.status} | ${JSON.stringify(data)}`,
      );
    }
  }

  console.log(`\nSummary: ${passed}/4 Sarvam models passed.\n`);
  process.exit(passed === 4 ? 0 : 1);
}

main().catch((err) => {
  console.error("Smoke test crashed:", err);
  process.exit(1);
});
