import {
  AgentState,
  ConversationAgent,
  InteractionType,
  type InteractionConfig,
} from "@sarvam/voice-agents-sdk/react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import {
  AudioModule,
  RecordingPresets,
  createAudioPlayer,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioRecorder,
} from "expo-audio";
import { File, Paths } from "expo-file-system";
import * as Speech from "expo-speech";
import { API_BASE_URL, DEFAULT_OPENING_BY_LANG } from "../constants/defaults";
import { SaathCallNativeAudioInterface } from "./nativeAudioInterface";
import type {
  CallSafetyMode,
  PersonaConfig,
  PrismScore,
  SupportedLanguage,
  TurnAnalysisPayload,
} from "../types";

export const MAX_LIVE_TURNS = 8;
export const MAX_VOICE_AGENT_SECONDS = 90;

export const isExpoGoRuntime =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

interface VoiceAgentConfigResponse {
  enabled: boolean;
  orgId?: string;
  workspaceId?: string;
  appId?: string;
  maleAppId?: string;
  femaleAppId?: string;
  version?: number;
}

type ChatTurn = { role: "user" | "assistant"; content: string };

function mapLanguageName(code: SupportedLanguage): string {
  switch (code) {
    case "hi-IN":
      return "Hindi";
    case "mr-IN":
      return "Marathi";
    case "gu-IN":
      return "Gujarati";
    case "bn-IN":
      return "Bengali";
    case "ta-IN":
      return "Tamil";
    case "te-IN":
      return "Telugu";
    case "kn-IN":
      return "Kannada";
    case "ml-IN":
      return "Malayalam";
    case "pa-IN":
      return "Punjabi";
    case "or-IN":
      return "Odia";
    case "en-IN":
    default:
      return "English";
  }
}

function fastOpeningGreeting(
  openingLine: string,
  language: SupportedLanguage,
): string {
  const clean = openingLine.trim();
  const fallback = DEFAULT_OPENING_BY_LANG[language] || "Hello beta?";
  if (!clean) return fallback;
  // If user switched persona to a regional language like Marathi, avoid starting
  // with a leftover Hindi/English preset greeting that pulls the LLM out of Marathi.
  if (
    language !== "hi-IN" &&
    language !== "en-IN" &&
    /^(hello beta|hey,\s*hello|hello\?\s*kahan)/i.test(clean)
  ) {
    return fallback;
  }
  if (clean.length <= 36) return clean;
  const firstClause = clean.split(/[?,.!]/)[0]?.trim();
  if (firstClause && firstClause.length >= 4 && firstClause.length <= 36) {
    return `${firstClause}?`;
  }
  return fallback;
}

export interface HybridVoiceSessionOptions {
  riderName: string;
  persona: PersonaConfig;
  catchphrases: string[];
  language: SupportedLanguage;
  mockMode: boolean;
  callMode: CallSafetyMode;
  onSpeakingChange: (speaking: boolean) => void;
  onStatusChange: (status: string) => void;
  onTurnAnalyzed: (payload: TurnAnalysisPayload) => void;
}

export class HybridVoiceSession {
  private opts: HybridVoiceSessionOptions;
  private stopped = false;
  private isMuted = false;
  private isHeld = false;
  private isSpeaker = false;
  private isEscalated = false;
  private mode: "mock" | "native-agent" | "expo-go-clip" = "mock";
  private turnCount = 0;
  private mockStep = 0;
  private turns: ChatTurn[] = [];

  // Native Voice Agent SDK handle
  private nativeAgent: {
    start: () => Promise<void>;
    waitForConnect: (t?: number) => Promise<boolean>;
    stop: () => Promise<void>;
    mute: () => void;
    unmute: () => void;
    isConnected: () => boolean;
  } | null = null;
  private nativeAudio: SaathCallNativeAudioInterface | null = null;
  private capTimer: ReturnType<typeof setTimeout> | null = null;
  private lastBotReply = "";
  private lastUserTranscript = { text: "", at: 0 };

  // Expo Go clip player / recorder handles
  private player: AudioPlayer | null = null;
  private recorder: AudioRecorder | null = null;
  private isRecording = false;
  private isBusy = false;

  constructor(opts: HybridVoiceSessionOptions) {
    this.opts = opts;
  }

  async start(): Promise<void> {
    if (this.opts.mockMode) {
      this.mode = "mock";
      this.opts.onStatusChange("mock: 0 credits (tap Record to speak turn)");
      await this.speakFallback(this.opts.persona.openingLine);
      return;
    }

    // Attempt full native Sarvam Voice Agents SDK inside EAS Dev / Production builds
    if (!isExpoGoRuntime) {
      const ok = await this.tryStartNativeVoiceAgent();
      if (ok) return;
    }

    // Smooth Expo Go / fallback mode via Vercel APIs (Saaras + 105B + Prism + Bulbul)
    this.mode = "expo-go-clip";
    await this.configureAudioMode();
    this.opts.onStatusChange(
      isExpoGoRuntime
        ? "expo-go live: tap Record to speak"
        : "clip live: tap Record to speak",
    );
    await this.speakViaVercelTts(this.opts.persona.openingLine);
  }

  private async configureAudioMode(): Promise<void> {
    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true,
        shouldPlayInBackground: false,
      });
    } catch {
      // ignore
    }
  }

  private async tryStartNativeVoiceAgent(): Promise<boolean> {
    try {
      this.opts.onStatusChange("agent: checking config...");
      const cfgRes = await fetch(`${API_BASE_URL}/api/voice-agent/config`);
      if (!cfgRes.ok) return false;
      const cfg = (await cfgRes.json()) as VoiceAgentConfigResponse;
      if (!cfg.enabled || !cfg.orgId || !cfg.workspaceId || !cfg.appId) {
        return false;
      }

      this.opts.onStatusChange("agent: connecting (native)...");
      if (this.stopped) return true;

      const resolvedAppId =
        this.opts.persona.voiceGender === "female"
          ? cfg.femaleAppId || cfg.appId
          : cfg.maleAppId || cfg.appId;

      const personaLang = this.opts.persona.language || this.opts.language;
      const personaLangName = mapLanguageName(personaLang);

      const audioInterface = new SaathCallNativeAudioInterface(
        16000,
        this.isSpeaker,
      );
      this.nativeAudio = audioInterface;
      const agent = new ConversationAgent({
        apiKey: "",
        baseUrl: `${API_BASE_URL}/api/voice-agent/`,
        config: {
          org_id: cfg.orgId,
          workspace_id: cfg.workspaceId,
          app_id: resolvedAppId,
          ...(cfg.version !== undefined ? { version: cfg.version } : {}),
          user_identifier: `rider-${Math.random().toString(36).slice(2, 10)}`,
          user_identifier_type: "custom",
          interaction_type: InteractionType.CALL,
          input_sample_rate: 16000,
          output_sample_rate: 16000,
          agent_variables: {
            rider_name: this.opts.riderName,
            persona_name: this.opts.persona.displayName,
            relation: this.opts.persona.relationLabel,
            voice_gender: this.opts.persona.voiceGender,
            language: personaLangName,
            reassurance_line: this.opts.persona.covertReassuranceLine,
          },
          initial_language_name: personaLangName as NonNullable<
            InteractionConfig["initial_language_name"]
          >,
          initial_bot_message: fastOpeningGreeting(
            this.opts.persona.openingLine,
            personaLang,
          ),
        },
        audioInterface,
        stateCallback: (nextState) => {
          if (this.stopped) return;
          if (nextState === AgentState.SPEAKING) {
            this.opts.onSpeakingChange(true);
            this.opts.onStatusChange("agent: speaking (native ws)");
          } else if (nextState === AgentState.LISTENING) {
            this.opts.onSpeakingChange(false);
            this.opts.onStatusChange("agent: live (sub-second)");
          } else if (nextState === AgentState.ERROR) {
            this.opts.onSpeakingChange(false);
            this.opts.onStatusChange("agent: ws error");
          }
        },
        transcriptCallback: async (msg) => {
          if (this.stopped) return;
          const role = String(msg.role || "").toLowerCase();
          const content = String(msg.content || "").trim();
          if (!content) return;
          if (role === "bot" || role === "assistant") {
            this.lastBotReply = content;
            return;
          }
          if (role === "user" && this.opts.callMode === "safety") {
            await this.scoreWithPrismBackground(content);
          }
        },
      });

      this.nativeAgent = agent;
      await agent.start();
      const connected = await agent.waitForConnect(12);
      if (!connected) {
        throw new Error("Voice Agent WebSocket connect timeout");
      }
      if (this.stopped) {
        await agent.stop().catch(() => {});
        return true;
      }

      this.mode = "native-agent";
      if (this.isMuted || this.isHeld) agent.mute();
      this.opts.onStatusChange("agent: live (sub-second)");

      this.capTimer = setTimeout(() => {
        this.opts.onStatusChange("agent: 90s credit cap reached");
        void agent.stop().catch(() => {});
      }, MAX_VOICE_AGENT_SECONDS * 1000);

      return true;
    } catch (err) {
      console.warn("[VoiceEngine] Native Voice Agent failed:", err);
      if (this.nativeAgent) {
        await this.nativeAgent.stop().catch(() => {});
        this.nativeAgent = null;
      }
      this.opts.onStatusChange(
        `agent fallback -> clip (${err instanceof Error ? err.message.slice(0, 24) : "err"})`,
      );
      return false;
    }
  }

  private async scoreWithPrismBackground(transcript: string): Promise<void> {
    const norm = transcript.toLowerCase();
    const now = Date.now();
    if (
      this.lastUserTranscript.text === norm &&
      now - this.lastUserTranscript.at < 5000
    ) {
      return;
    }
    this.lastUserTranscript = { text: norm, at: now };

    try {
      const res = await fetch(`${API_BASE_URL}/api/prism`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript,
          catchphrases: this.opts.catchphrases,
          riderName: this.opts.riderName,
        }),
      });
      if (!res.ok || this.stopped) return;
      const data = (await res.json()) as {
        score?: PrismScore;
        triggered?: boolean;
        matchedReason?: string | null;
      };
      if (!data.score) return;
      if (data.triggered) this.isEscalated = true;
      this.opts.onTurnAnalyzed({
        transcript,
        reply: this.lastBotReply,
        prism: data.score,
        triggered: Boolean(data.triggered),
        matchedReason: data.matchedReason ?? null,
      });
    } catch {
      // ignore transient Prism errors
    }
  }

  setMute(muted: boolean): void {
    this.isMuted = muted;
    if (this.nativeAgent?.isConnected()) {
      if (muted || this.isHeld) this.nativeAgent.mute();
      else this.nativeAgent.unmute();
    }
  }

  setHeld(held: boolean): void {
    this.isHeld = held;
    this.nativeAudio?.setHeld(held);
    if (this.player) {
      this.player.volume = held ? 0 : 1.0;
    }
    if (this.nativeAgent?.isConnected()) {
      if (this.isMuted || held) this.nativeAgent.mute();
      else this.nativeAgent.unmute();
    }
  }

  setSpeaker(speaker: boolean): void {
    this.isSpeaker = speaker;
    this.nativeAudio?.setSpeaker(speaker);
    if (this.player && !this.isHeld) {
      this.player.volume = 1.0;
    }
  }

  setEscalated(escalated: boolean): void {
    this.isEscalated = escalated;
  }

  getMode(): "mock" | "native-agent" | "expo-go-clip" {
    return this.mode;
  }

  /**
   * Mock Mode: advances realistic conversation turn.
   * Expo Go / Clip Live Mode: toggles recording ON / OFF and sends clip to Vercel STT -> Prism + 105B -> TTS.
   */
  async toggleRecordOrAdvance(): Promise<boolean> {
    if (this.mode === "mock") {
      await this.runMockTurn(false);
      return false;
    }
    if (this.mode === "native-agent") {
      // Continuous streaming already active
      return false;
    }

    if (this.isRecording) {
      await this.stopAndSendRecording();
      return false;
    }
    return this.startRecording();
  }

  async simulateCatchphraseTurn(): Promise<void> {
    await this.runMockTurn(true);
  }

  private async runMockTurn(forceCatchphrase: boolean): Promise<void> {
    if (this.isBusy || this.stopped) return;
    this.isBusy = true;
    try {
      const step = this.mockStep;
      this.mockStep += 1;
      const isSafety = this.opts.callMode === "safety";
      const phrase = this.opts.catchphrases[0] || "blue file bag mein hai";
      const shouldTrigger =
        isSafety && (forceCatchphrase || (!this.isEscalated && step >= 1));
      const now = new Date().toISOString();

      let transcript = `Haan ${this.opts.persona.displayName}, thoda traffic hai, 15 minute mein pahunch jaunga.`;
      let reply = this.opts.persona.covertReassuranceLine;
      let prism: PrismScore = {
        safePhraseTriggered: 0.08,
        distressProbability: 0.14,
        urgencyLevel: 1.6,
        timestamp: now,
      };
      let triggered = false;
      let matchedReason: string | null = null;

      if (shouldTrigger) {
        transcript = `Haan ${this.opts.persona.displayName}, woh ${phrase}, bas 10 minute mein aa rahi hoon.`;
        prism = {
          safePhraseTriggered: 0.95,
          distressProbability: 0.87,
          urgencyLevel: 9.0,
          timestamp: now,
        };
        triggered = true;
        matchedReason = `Sarvam Prism (Mock): Catchphrase matched ("${phrase}")`;
        this.isEscalated = true;
      }

      if (isSafety) {
        this.opts.onTurnAnalyzed({
          transcript,
          reply,
          prism,
          triggered,
          matchedReason,
        });
      }
      await this.speakFallback(reply);
    } finally {
      this.isBusy = false;
    }
  }

  private async startRecording(): Promise<boolean> {
    if (this.isBusy || this.turnCount >= MAX_LIVE_TURNS) return false;
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      this.opts.onStatusChange("mic: permission denied");
      return false;
    }

    try {
      await this.configureAudioMode();
      const rec = new AudioModule.AudioRecorder(RecordingPresets.HIGH_QUALITY);
      await rec.prepareToRecordAsync();
      rec.record();
      this.recorder = rec;
      this.isRecording = true;
      this.opts.onStatusChange("mic: recording (tap Record to send)");
      return true;
    } catch {
      this.opts.onStatusChange("mic: failed to start");
      return false;
    }
  }

  private async stopAndSendRecording(): Promise<void> {
    const rec = this.recorder;
    this.recorder = null;
    this.isRecording = false;
    if (!rec) return;

    this.isBusy = true;
    try {
      this.opts.onStatusChange("stt: transcribing...");
      await rec.stop();
      const uri = rec.uri;
      if (!uri) {
        this.opts.onStatusChange("stt: no audio captured");
        return;
      }

      const form = new FormData();
      form.append("file", {
        uri,
        name: "turn.m4a",
        type: "audio/mp4",
      } as unknown as Blob);
      form.append("languageCode", this.opts.persona.language || this.opts.language);

      const sttRes = await fetch(`${API_BASE_URL}/api/stt`, {
        method: "POST",
        body: form,
      });
      if (!sttRes.ok) {
        this.opts.onStatusChange(`stt err ${sttRes.status}`);
        return;
      }
      const sttData = (await sttRes.json()) as { transcript?: string };
      const transcript = (sttData.transcript || "").trim();
      if (transcript.length < 2) {
        this.opts.onStatusChange("stt: no speech heard");
        return;
      }

      this.turnCount += 1;
      const isSafety = this.opts.callMode === "safety";
      this.opts.onStatusChange(`thinking (${this.turnCount}/${MAX_LIVE_TURNS})...`);

      const chatReq = fetch(`${API_BASE_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "decoy_turn",
          riderName: this.opts.riderName,
          persona: {
            displayName: this.opts.persona.displayName,
            relationLabel: this.opts.persona.relationLabel,
            language: this.opts.persona.language || this.opts.language,
            covertReassuranceLine: this.opts.persona.covertReassuranceLine,
          },
          turns: this.turns.slice(-4),
          latestUserTranscript: transcript,
          covertSosActive: this.isEscalated,
        }),
      });

      const prismReq = isSafety
        ? fetch(`${API_BASE_URL}/api/prism`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              transcript,
              catchphrases: this.opts.catchphrases,
              riderName: this.opts.riderName,
            }),
          })
        : Promise.resolve(null);

      const [chatRes, prismRes] = await Promise.all([chatReq, prismReq]);

      let reply = this.opts.persona.covertReassuranceLine;
      if (chatRes.ok) {
        const cData = (await chatRes.json()) as { reply?: string };
        if (cData.reply) reply = cData.reply;
      }

      this.turns = [
        ...this.turns,
        { role: "user" as const, content: transcript },
        { role: "assistant" as const, content: reply },
      ].slice(-4);

      if (isSafety && prismRes && prismRes.ok) {
        const pData = (await prismRes.json()) as {
          score?: PrismScore;
          triggered?: boolean;
          matchedReason?: string | null;
        };
        if (pData.score) {
          if (pData.triggered) this.isEscalated = true;
          this.opts.onTurnAnalyzed({
            transcript,
            reply,
            prism: pData.score,
            triggered: Boolean(pData.triggered),
            matchedReason: pData.matchedReason ?? null,
          });
        }
      }

      this.opts.onStatusChange(
        `tts: speaking (${this.turnCount}/${MAX_LIVE_TURNS})`,
      );
      await this.speakViaVercelTts(reply);
    } catch {
      this.opts.onStatusChange("voice err: network failed");
    } finally {
      this.isBusy = false;
    }
  }

  private async speakViaVercelTts(text: string): Promise<void> {
    if (this.stopped || !text.trim()) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/tts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          languageCode: this.opts.persona.language || this.opts.language,
          voiceGender: this.opts.persona.voiceGender || "female",
        }),
      });
      if (!res.ok) throw new Error("TTS failed");
      const data = (await res.json()) as { audioBase64?: string };
      if (!data.audioBase64 || this.stopped) {
        await this.speakFallback(text);
        return;
      }

      // Save base64 MP3 into Expo FileSystem cache and play via expo-audio
      const outFile = new File(Paths.cache, `saathcall-tts-${Date.now()}.mp3`);
      outFile.write(data.audioBase64, { encoding: "base64" });

      if (this.player) {
        this.player.remove();
        this.player = null;
      }
      const player = createAudioPlayer(outFile.uri);
      player.volume = this.isHeld ? 0 : 1.0;
      this.player = player;
      this.opts.onSpeakingChange(true);
      player.play();

      // Clear speaking animation once playback completes
      setTimeout(() => {
        if (!this.stopped) this.opts.onSpeakingChange(false);
      }, Math.min(9000, Math.max(1800, text.length * 65)));
    } catch {
      await this.speakFallback(text);
    }
  }

  private async speakFallback(text: string): Promise<void> {
    if (this.stopped || !text.trim()) return;
    try {
      Speech.stop();
      const targetLang =
        this.opts.persona.language || this.opts.language || "hi-IN";
      const wantMale = this.opts.persona.voiceGender === "male";

      let chosenVoiceId: string | undefined;
      try {
        const voices = await Speech.getAvailableVoicesAsync();
        const langPrefix = targetLang.split("-")[0].toLowerCase();
        const langVoices = voices.filter((v) =>
          (v.language || "").toLowerCase().startsWith(langPrefix),
        );
        const pool =
          langVoices.length > 0
            ? langVoices
            : voices.filter((v) =>
                (v.language || "").toLowerCase().startsWith("en"),
              );
        const maleNames = /\b(rishi|neel|daniel|alex|aaron|arthur|gordon|fred|oliver|male)\b/i;
        const femaleNames = /\b(lekha|vani|isha|samantha|karen|moira|tessa|veena|siri.*female|female)\b/i;
        const matched = pool.find((v) => {
          const hay = `${v.name || ""} ${v.identifier || ""}`;
          return wantMale ? maleNames.test(hay) : femaleNames.test(hay);
        });
        if (matched?.identifier) {
          chosenVoiceId = matched.identifier;
        }
      } catch {
        // ignore if OS doesn't list voices
      }

      if (this.stopped) return;
      this.opts.onSpeakingChange(true);
      Speech.speak(text, {
        language: targetLang,
        ...(chosenVoiceId ? { voice: chosenVoiceId } : {}),
        pitch: chosenVoiceId ? 1.0 : wantMale ? 0.82 : 1.15,
        rate: 0.96,
        volume: this.isHeld ? 0 : 1.0,
        onDone: () => {
          if (!this.stopped) this.opts.onSpeakingChange(false);
        },
        onError: () => {
          if (!this.stopped) this.opts.onSpeakingChange(false);
        },
      });
    } catch {
      this.opts.onSpeakingChange(false);
    }
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.capTimer) {
      clearTimeout(this.capTimer);
      this.capTimer = null;
    }
    try {
      Speech.stop();
    } catch {
      // ignore
    }
    if (this.recorder) {
      try {
        await this.recorder.stop();
      } catch {
        // ignore
      }
      this.recorder = null;
    }
    if (this.player) {
      try {
        this.player.pause();
        this.player.remove();
      } catch {
        // ignore
      }
      this.player = null;
    }
    if (this.nativeAgent) {
      try {
        await this.nativeAgent.stop();
      } catch {
        // ignore
      }
      this.nativeAgent = null;
    }
    this.nativeAudio = null;
    this.opts.onSpeakingChange(false);
  }
}
