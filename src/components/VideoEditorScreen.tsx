"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Play, Pause, Square, Scissors, Mic, UploadCloud, Camera, Film, Move,
  Type as TypeIcon, PanelsTopLeft, Sparkles, Waves, RotateCcw, ZoomIn, ZoomOut,
  Video as VideoIcon, StopCircle, Dot, Repeat, Layers, ChevronLeft, ChevronRight,
  SkipBack, SkipForward, Settings,
} from "lucide-react";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { storage } from "../lib/firebase";
import { ref as storageRef, uploadBytesResumable, getDownloadURL, UploadTask } from "firebase/storage";

/* ----------------------------- Helpers & Types ----------------------------- */
type Facing = "user" | "environment";
type SourceKind = "none" | "uploaded" | "recorded";
type Tool = "select" | "cut" | "text" | "fx" | "transitions" | "media";
type FxPreset = "none" | "bw" | "filmic" | "warm";

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
const formatTime = (s: number) => {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
};
const fxToCss = (fx: FxPreset) => {
  switch (fx) {
    case "bw": return "grayscale(1) contrast(1.05)";
    case "filmic": return "contrast(1.08) saturate(0.9) brightness(1.02)";
    case "warm": return "saturate(1.15) hue-rotate(-8deg)";
    default: return "none";
  }
};
const pickRecorderMime = () => {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  for (const t of candidates) {
    try { if ((window as any).MediaRecorder?.isTypeSupported?.(t)) return t; } catch {}
  }
  return "";
};

/* -------------------------------- Component -------------------------------- */
export default function VideoEditorScreen() {
  // Refs
  const programRef = useRef<HTMLVideoElement>(null);
  const sourceRef = useRef<HTMLVideoElement>(null);
  const sliderRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Media
  const [srcURL, setSrcURL] = useState("");
  const [sourceURL, setSourceURL] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [kind, setKind] = useState<SourceKind>("none");

  // Recording
  const [facing, setFacing] = useState<Facing>("user");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [recorder, setRecorder] = useState<MediaRecorder | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isPausedRec, setIsPausedRec] = useState(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);

  // Durations / transport
  const [fileDuration, setFileDuration] = useState(0);
  const [measuredDuration, setMeasuredDuration] = useState(0);
  const effectiveDuration =
    kind === "recorded" && measuredDuration > 0 ? measuredDuration : fileDuration;

  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [isSeeking, setIsSeeking] = useState(false);
  const [timelineZoom, setTimelineZoom] = useState(1);

  // Trim region
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const MIN_GAP = 0.05;

  // Recording timer
  const recordStartRef = useRef<number | null>(null);
  const recordAccumRef = useRef<number>(0);
  const [recordElapsed, setRecordElapsed] = useState(0);

  // Live mic meter (left viewer)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const micRafRef = useRef<number>(0);
  const [micLevel, setMicLevel] = useState(0);

  // Program meters (A1 + Master)
  const [a1Level, setA1Level] = useState(0);
  const [masterLevel, setMasterLevel] = useState(0);

  // Program audio graph (for playback + meters)
  const progCtxRef = useRef<AudioContext | null>(null);
  const progSrcNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const progAnalyserRef = useRef<AnalyserNode | null>(null);
  const progGainRef = useRef<GainNode | null>(null);
  const progRafRef = useRef<number>(0);

  // Upload
  const [uploadPct, setUploadPct] = useState(0);
  const uploadTaskRef = useRef<UploadTask | null>(null);

  // Inspector
  const [playbackRate, setPlaybackRate] = useState(1);
  const [volume, setVolume] = useState(1);
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [overlayText, setOverlayText] = useState("");

  // Tools / FX / Transitions
  const [tool, setTool] = useState<Tool>("select");
  const [fxPreset, setFxPreset] = useState<FxPreset>("none");
  const [edgeFade, setEdgeFade] = useState<boolean>(false);

  /* ---------------- Program audio graph (build/cleanup + meters) ---------------- */
  const ensureProgramAudioGraph = async (videoEl: HTMLVideoElement | null) => {
    if (!videoEl) return;
    const ACtx: any = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!ACtx) return;
    if (!progCtxRef.current) {
      progCtxRef.current = new ACtx();
    }
    const ctx = progCtxRef.current!;
    if (!progSrcNodeRef.current) {
      try {
        const src = ctx.createMediaElementSource(videoEl);
        const gain = ctx.createGain();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.85;

        src.connect(gain);
        gain.connect(analyser);
        gain.connect(ctx.destination);

        progSrcNodeRef.current = src;
        progGainRef.current = gain;
        progAnalyserRef.current = analyser;

        const data = new Uint8Array(analyser.fftSize);
        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            const f = (data[i] - 128) / 128;
            sum += f * f;
          }
          const rms = Math.sqrt(sum / data.length);
          setA1Level(rms);
          setMasterLevel(rms);
          progRafRef.current = requestAnimationFrame(tick);
        };
        if (progRafRef.current) cancelAnimationFrame(progRafRef.current);
        progRafRef.current = requestAnimationFrame(tick);
      } catch (e) {
        console.warn("Failed to create media element source", e);
      }
    }
  };

  const cleanupProgramAudioGraph = async () => {
    try { if (progRafRef.current) cancelAnimationFrame(progRafRef.current); } catch {}
    progRafRef.current = 0;
    try { progAnalyserRef.current?.disconnect(); } catch {}
    try { progGainRef.current?.disconnect(); } catch {}
    try { progSrcNodeRef.current?.disconnect(); } catch {}
    progAnalyserRef.current = null;
    progGainRef.current = null;
    progSrcNodeRef.current = null;
    try { await progCtxRef.current?.close(); } catch {}
    progCtxRef.current = null;
  };

  /* -------------------------- File pick / import button -------------------------- */
  const onPickFile: React.ChangeEventHandler<HTMLInputElement> = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (srcURL) URL.revokeObjectURL(srcURL);
    const url = URL.createObjectURL(file);
    setSelectedFile(file);
    setSrcURL(url);
    setSourceURL(url);
    setKind("uploaded");
    setPlaying(false);
    setPosition(0);
    setFileDuration(0);
    setMeasuredDuration(0);
    setTrimStart(0);
    setTrimEnd(0);
  };
  /* -------------------------------- Recording flow -------------------------------- */
  const startRecording = async () => {
    if (srcURL) { URL.revokeObjectURL(srcURL); setSrcURL(""); }
    setPermissionError(null);
    setSelectedFile(null);
    setKind("recorded");
    setFileDuration(0);
    setMeasuredDuration(0);
    setPosition(0);
    setPlaying(false);
    setTrimStart(0);
    setTrimEnd(0);
    setRecordElapsed(0);
    recordAccumRef.current = 0;
    recordStartRef.current = null;
    setIsPausedRec(false);

    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: true });
      setStream(s);
      setCountdown(3);
      const id = window.setInterval(() => {
        setCountdown((c) => {
          if (c === null) { clearInterval(id); return c; }
          if (c <= 1) { clearInterval(id); return 0; }
          return (c ?? 0) - 1;
        });
      }, 1000);
    } catch (err: any) {
      console.error(err);
      setPermissionError("Camera/Microphone permission denied. Allow access and retry.");
      setCountdown(null);
      setIsRecording(false);
      setRecorder(null);
      setStream(null);
    }
  };

  const startMediaRecorder = (s: MediaStream) => {
    const mime = pickRecorderMime();
    const mr = mime ? new MediaRecorder(s, { mimeType: mime }) : new MediaRecorder(s);
    const chunks: Blob[] = [];

    mr.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data as Blob); };

    mr.onstop = () => {
      s.getTracks().forEach((t) => t.stop());
      setStream(null);

      const blob = new Blob(chunks, { type: mime || "video/webm" });
      const file = new File([blob], `recorded-${Date.now()}.webm`, { type: blob.type });
      const url = URL.createObjectURL(blob);

      setSelectedFile(file);
      setSrcURL(url);
      setSourceURL(url);
      setKind("recorded");

      const elapsedTotal =
        recordAccumRef.current +
        (recordStartRef.current ? (performance.now() - recordStartRef.current) / 1000 : 0);
      const dur = Math.max(0.001, elapsedTotal);
      setMeasuredDuration(dur);
      setTrimStart(0);
      setTrimEnd(dur);

      setIsRecording(false);
      setRecorder(null);
      setCountdown(null);
      setIsPausedRec(false);
      recordStartRef.current = null;
      recordAccumRef.current = 0;
      setRecordElapsed(0);
    };

    mr.onpause = () => {
      setIsPausedRec(true);
      if (recordStartRef.current) {
        recordAccumRef.current += (performance.now() - recordStartRef.current) / 1000;
        recordStartRef.current = null;
      }
    };
    mr.onresume = () => { setIsPausedRec(false); recordStartRef.current = performance.now(); };

    recordStartRef.current = performance.now();
    mr.start();
    setRecorder(mr);
    setIsRecording(true);
    setCountdown(null);
  };

  const stopRecording = () => {
    if (recorder) {
      try { recorder.stop(); } catch {}
    } else {
      if (stream) { stream.getTracks().forEach((t) => t.stop()); setStream(null); }
      setIsRecording(false); setCountdown(null); setRecorder(null); setRecordElapsed(0); setIsPausedRec(false);
      recordStartRef.current = null; recordAccumRef.current = 0;
    }
  };
  const togglePauseRecording = () => {
    if (!recorder) return;
    if (!isPausedRec) { try { recorder.pause(); } catch {} }
    else { try { recorder.resume(); } catch {} }
  };

  useEffect(() => { if (countdown === 0 && stream && !recorder) startMediaRecorder(stream); }, [countdown]); // eslint-disable-line

  // Attach live stream to Source viewer
  useEffect(() => {
    const v = sourceRef.current;
    if (!v) return;
    (v as any).playsInline = true;
    v.muted = true;
    const attach = async () => {
      try {
        if (stream) {
          const onlyVideo = new MediaStream(stream.getVideoTracks());
          v.srcObject = onlyVideo;
          await v.play().catch(async () => {
            await new Promise((res) => v.addEventListener("canplay", () => res(null), { once: true }));
            try { await v.play(); } catch {}
          });
        } else {
          v.pause(); v.srcObject = null;
          if (sourceURL) v.src = sourceURL;
        }
      } catch (e) { console.warn("Source attach failed", e); }
    };
    attach();
  }, [stream, sourceURL]);

  const flipCamera = async () => {
    const newFacing: Facing = facing === "user" ? "environment" : "user";
    setFacing(newFacing);
    if (!stream || recorder) return;
    try {
      stream.getTracks().forEach((t) => t.stop());
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: newFacing }, audio: true });
      setStream(s);
    } catch (e) { console.warn("Flip failed", e); }
  };

  /* ------------------------------- Mic meter (live) ------------------------------- */
  useEffect(() => {
    const cleanup = async () => {
      if (micRafRef.current) cancelAnimationFrame(micRafRef.current);
      try { analyserRef.current?.disconnect(); } catch {}
      analyserRef.current = null;
      try { await audioCtxRef.current?.close(); } catch {}
      audioCtxRef.current = null;
      setMicLevel(0);
    };
    const setup = async () => {
      if (!stream || stream.getAudioTracks().length === 0) { await cleanup(); return; }
      const ACtx: any = (window as any).AudioContext || (window as any).webkitAudioContext;
      const ctx: AudioContext = new ACtx();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.8;
      src.connect(analyser); analyserRef.current = analyser;
      const data = new Uint8Array(analyser.fftSize);
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v; }
        setMicLevel(Math.sqrt(sum / data.length));
        micRafRef.current = requestAnimationFrame(tick);
      };
      micRafRef.current = requestAnimationFrame(tick);
    };
    setup(); return () => { cleanup(); };
  }, [stream]);

  /* -------------------------- Program duration / metadata ------------------------- */
  const onLoadedMetadata: React.ReactEventHandler<HTMLVideoElement> = (e) => {
    const d = e.currentTarget.duration;
    if (isFinite(d) && d > 0) {
      setFileDuration(d);
      setTrimStart(0);
      setTrimEnd(d);
    }
    setPosition(0);
    sliderRef.current && (sliderRef.current.value = "0");
  };

  // When a new srcURL arrives (uploaded or recorded), reset and reload the video element
  useEffect(() => {
    const v = programRef.current;
    if (!v || !srcURL) return;
    setPlaying(false);
    setPosition(0);
    try { v.pause(); } catch {}
    try { v.load(); } catch {}
  }, [srcURL]);

  // Cleanup the program audio graph when the source changes
  useEffect(() => {
    return () => { cleanupProgramAudioGraph(); };
  }, [srcURL]);

  // Keep trim inside duration
  useEffect(() => {
    if (effectiveDuration > 0) {
      setTrimStart((s) => clamp(s, 0, Math.max(0, effectiveDuration - MIN_GAP)));
      setTrimEnd((e) => clamp(e || effectiveDuration, MIN_GAP, effectiveDuration));
    }
  }, [effectiveDuration]);

  // Keep playhead in [in,out]
  useEffect(() => { if (position < trimStart) setPosition(trimStart); else if (position > trimEnd) setPosition(trimEnd); }, [trimStart, trimEnd]); // eslint-disable-line

  // Sync playhead + loop
  useEffect(() => {
    const v = programRef.current; if (!v) return;
    let rafId = 0; let fvId = 0 as unknown as number;
    const stopOrLoop = () => {
      const t = v.currentTime || 0;
      if (t >= trimEnd - 0.001) {
        if (loop) { v.currentTime = trimStart; setPosition(trimStart); return false; }
        v.pause(); setPlaying(false); setPosition(trimEnd); return true;
      }
      return false;
    };
    const setPos = () => { if (!isSeeking && !stopOrLoop()) setPosition(v.currentTime || 0); rafId = requestAnimationFrame(setPos); };
    const frameCb = (_now: number, meta: { mediaTime: number }) => {
      if (!isSeeking) { if (!stopOrLoop()) setPosition(meta.mediaTime || 0); }
      if (!v.paused && !v.ended) (v as any).requestVideoFrameCallback?.(frameCb);
    };
    if (playing) {
      if ((v as any).requestVideoFrameCallback) { fvId = (v as any).requestVideoFrameCallback(frameCb); }
      else { rafId = requestAnimationFrame(setPos); }
    }
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (fvId && (v as any).cancelVideoFrameCallback) { try { (v as any).cancelVideoFrameCallback(fvId); } catch {} }
    };
  }, [playing, isSeeking, trimEnd, trimStart, loop]);

  // Keep slider aligned (when not dragging)
  useEffect(() => { if (sliderRef.current && !isSeeking) sliderRef.current.value = String(position); }, [position, isSeeking]);

  // Recording on-screen timer
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (isRecording && !isPausedRec && recordStartRef.current) {
        const elapsed = recordAccumRef.current + (performance.now() - recordStartRef.current) / 1000;
        setRecordElapsed(elapsed);
      }
      raf = requestAnimationFrame(tick);
    };
    if (isRecording) raf = requestAnimationFrame(tick);
    return () => { if (raf) cancelAnimationFrame(raf); };
  }, [isRecording, isPausedRec]);

  /* -------------------------------- Transport ops -------------------------------- */
  const onPlay = async () => {
    const v = programRef.current; if (!v) return;
    if ((v.currentTime || 0) >= trimEnd - 0.001) { v.currentTime = trimStart; setPosition(trimStart); }
    await ensureProgramAudioGraph(v);
    try { await progCtxRef.current?.resume(); } catch {}
    v.playbackRate = playbackRate; v.volume = volume;
    try { await v.play(); setPlaying(true); } catch (e) { console.warn("Play failed", e); }
  };
  const onPause = () => { programRef.current?.pause(); setPlaying(false); };
  const onStop = () => { const v = programRef.current; if (!v) return; v.pause(); v.currentTime = trimStart; setPosition(trimStart); setPlaying(false); };

  const onSeekStart = () => { setIsSeeking(true); programRef.current?.pause(); };
  const onSeekMove: React.ChangeEventHandler<HTMLInputElement> = (e) => {
    const t = clamp(parseFloat(e.currentTarget.value), trimStart, trimEnd);
    if (!Number.isFinite(t)) return;
    setPosition(t); if (programRef.current) programRef.current.currentTime = t;
  };
  const onSeekEnd = (e: React.SyntheticEvent<HTMLInputElement>) => {
    const t = clamp(parseFloat((e.currentTarget as HTMLInputElement).value), trimStart, trimEnd);
    if (programRef.current) programRef.current.currentTime = t;
    setIsSeeking(false); if (playing) programRef.current?.play().catch(() => {});
  };

  /* ---------------------------- Keyboard shortcuts ---------------------------- */
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement)?.isContentEditable;
      if (typing) return;

      if (e.code === "Space" || e.code === "KeyK") { e.preventDefault(); playing ? onPause() : onPlay(); }
      else if (e.code === "KeyJ") { const v = programRef.current; if (!v) return; const t = clamp((v.currentTime || 0) - 5, trimStart, trimEnd); v.currentTime = t; setPosition(t); }
      else if (e.code === "KeyL") { const v = programRef.current; if (!v) return; const t = clamp((v.currentTime || 0) + 5, trimStart, trimEnd); v.currentTime = t; setPosition(t); }
      else if (e.code === "ArrowLeft") { const v = programRef.current; if (!v) return; const t = clamp((v.currentTime || 0) - 1, trimStart, trimEnd); v.currentTime = t; setPosition(t); }
      else if (e.code === "ArrowRight") { const v = programRef.current; if (!v) return; const t = clamp((v.currentTime || 0) + 1, trimStart, trimEnd); v.currentTime = t; setPosition(t); }
      else if (e.code === "KeyR") { e.preventDefault(); !isRecording && countdown === null ? startRecording() : stopRecording(); }
      else if (e.code === "KeyB") { const mid = trimStart + (trimEnd - trimStart) / 2; if (position <= mid) setTrimStart(clamp(position, 0, trimEnd - MIN_GAP)); else setTrimEnd(clamp(position, trimStart + MIN_GAP, effectiveDuration)); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [playing, trimStart, trimEnd, isRecording, countdown, position, effectiveDuration]);

  /* ------------------------------- Export / Upload ------------------------------- */
  const onExport = () => {
    if (!selectedFile) return;
    if (uploadTaskRef.current) return;
    const ref = storageRef(storage, `videos/${selectedFile.name}`);
    const task = uploadBytesResumable(ref, selectedFile);
    uploadTaskRef.current = task;
    setUploadPct(0);
    task.on(
      "state_changed",
      (s) => setUploadPct((s.bytesTransferred / s.totalBytes) * 100),
      (err) => { console.error("Upload failed", err); uploadTaskRef.current = null; },
      async () => {
        const url = await getDownloadURL(task.snapshot.ref);
        console.log("Download URL:", url);
        setUploadPct(100); uploadTaskRef.current = null; setTimeout(() => setUploadPct(0), 900);
      }
    );
  };
  const cancelUpload = () => { try { uploadTaskRef.current?.cancel(); } catch {} uploadTaskRef.current = null; setUploadPct(0); };

  /* ----------------------- Keep GainNode synced with volume ----------------------- */
  useEffect(() => { if (progGainRef.current) { try { progGainRef.current.gain.value = volume; } catch {} } }, [volume]);

  /* ------------------------------ Derived UI values ------------------------------ */
  const micPct = Math.max(0, Math.min(1, micLevel * 3)) * 100;
  const leftPct = effectiveDuration ? (trimStart / effectiveDuration) * 100 : 0;
  const rightPct = effectiveDuration ? 100 - (trimEnd / effectiveDuration) * 100 : 0;

  const ticks = useMemo(() => {
    const d = Math.max(1, Math.floor(effectiveDuration));
    const step = d <= 15 ? 1 : d <= 60 ? 5 : 10;
    const arr: number[] = [];
    for (let t = 0; t <= effectiveDuration + 0.001; t += step) arr.push(Math.min(t, effectiveDuration));
    return arr;
  }, [effectiveDuration]);
  /* ------------------------------------ UI ------------------------------------ */
  return (
    <div className="min-h-screen bg-[#0f1115] text-white">
      {/* Top bar */}
      <div className="sticky top-0 z-40 border-b border-white/10 bg-[#0f1115]/80 backdrop-blur">
        <div className="px-4 py-2 flex items-center gap-3">
          <PanelsTopLeft className="w-5 h-5 opacity-80" />
          <span className="font-semibold tracking-wide">Lunatic Studio — Edit</span>

          <div className="ml-auto flex items-center gap-2">
            <Button className="gap-2 bg-white/10 hover:bg-white/15" onClick={() => setLoop((l) => !l)}>
              <Repeat className={`w-4 h-4 ${loop ? "text-teal-400" : ""}`} />
              Loop
            </Button>

            <div className="hidden md:flex items-center gap-2 px-2 py-1 rounded bg-white/5">
              <ZoomOut className="w-4 h-4" />
              <input
                type="range"
                min={1}
                max={4}
                step={1}
                value={timelineZoom}
                onChange={(e) => setTimelineZoom(parseInt(e.target.value))}
                className="w-28 accent-teal-400"
              />
              <ZoomIn className="w-4 h-4" />
            </div>

            <Button className="gap-2 bg-teal-600 hover:bg-teal-700" onClick={onExport} disabled={!selectedFile || !!uploadTaskRef.current}>
              <UploadCloud className="w-4 h-4" /> Export
            </Button>
            <Settings className="w-4 h-4 opacity-70 ml-1" />
          </div>
        </div>
      </div>

      {/* Resizable main area */}
      <div className="h-[calc(100vh-44px)]">
        <PanelGroup direction="horizontal" className="h-full">
          {/* LEFT: Tools/Vault */}
          <Panel defaultSize={18} minSize={14} maxSize={26} className="border-r border-white/10">
            <div className="h-full grid grid-rows-[auto_1fr_auto]">
              {/* Tool rail */}
              <div className="flex items-center gap-2 p-2 border-b border-white/10 bg-white/5">
                <button title="Select (V)" onClick={() => setTool("select")} className={`p-2 rounded-lg hover:bg-white/10 ${tool === "select" ? "bg-white/10" : ""}`}>
                  <Move className="w-4 h-4" />
                </button>
                <button title="Cut (B)" onClick={() => setTool("cut")} className={`p-2 rounded-lg hover:bg-white/10 ${tool === "cut" ? "bg-white/10" : ""}`}>
                  <Scissors className="w-4 h-4" />
                </button>
                <button title="Text" onClick={() => setTool("text")} className={`p-2 rounded-lg hover:bg-white/10 ${tool === "text" ? "bg-white/10" : ""}`}>
                  <TypeIcon className="w-4 h-4" />
                </button>
                <button title="FX" onClick={() => setTool("fx")} className={`p-2 rounded-lg hover:bg-white/10 ${tool === "fx" ? "bg-white/10" : ""}`}>
                  <Sparkles className="w-4 h-4" />
                </button>
                <button title="Transitions" onClick={() => setTool("transitions")} className={`p-2 rounded-lg hover:bg-white/10 ${tool === "transitions" ? "bg-white/10" : ""}`}>
                  <Waves className="w-4 h-4" />
                </button>
                <button
                  title="Media"
                  onClick={() => { setTool("media"); fileInputRef.current?.click(); }}
                  className={`p-2 rounded-lg hover:bg-white/10 ml-auto ${tool === "media" ? "bg-white/10" : ""}`}
                >
                  <Film className="w-4 h-4" />
                </button>
                <input ref={fileInputRef} type="file" accept="video/*" className="hidden" onChange={onPickFile} />
              </div>

              {/* Vault */}
              <div className="overflow-auto p-2">
                <div className="text-sm font-medium text-white/80 mb-2">Vault</div>
                <label className="flex items-center justify-center gap-2 w-full py-2 rounded-lg bg-white/10 hover:bg-white/15 cursor-pointer text-sm">
                  <UploadCloud className="w-4 h-4" />
                  <span>Import Video</span>
                  <input type="file" accept="video/*" className="hidden" onChange={onPickFile} />
                </label>
                {srcURL ? (
                  <div className="mt-2 text-xs text-white/60 break-all">{selectedFile?.name || "Recorded Clip"}</div>
                ) : (
                  <div className="mt-2 text-xs text-white/40">No media loaded</div>
                )}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} onClick={() => sourceURL && setSourceURL(sourceURL)} className="aspect-video rounded-md bg-white/10 border border-white/15" />
                  ))}
                </div>
              </div>

              {/* Record controls */}
              <div className="p-2 border-t border-white/10 bg-white/5 grid grid-cols-3 gap-2">
                {!isRecording && countdown === null ? (
                  <Button title="Use Camera (R)" onClick={startRecording} className="gap-2 bg-teal-600 hover:bg-teal-700 col-span-2">
                    <VideoIcon className="w-4 h-4" /> Record
                  </Button>
                ) : (
                  <Button title="Stop & Save" onClick={stopRecording} className="gap-2 col-span-2 bg-red-600 hover:bg-red-700 text-white">
                    <StopCircle className="w-4 h-4" /> Stop
                  </Button>
                )}
                <Button title={isPausedRec ? "Resume" : "Pause"} onClick={togglePauseRecording} disabled={!isRecording} className="gap-2 bg-white/10 hover:bg-white/15">
                  <RotateCcw className="w-4 h-4" /> {isPausedRec ? "Resume" : "Pause"}
                </Button>
                <Button title="Flip camera" onClick={flipCamera} disabled={!!recorder} className="gap-2 col-span-3 bg-white/10 hover:bg-white/15">
                  <Camera className="w-4 h-4" /> Flip
                </Button>
                {permissionError && <div className="col-span-3 text-[11px] text-yellow-300/90">{permissionError}</div>}
              </div>
            </div>
          </Panel>

          <PanelResizeHandle className="w-[3px] bg-white/10" />

          {/* CENTER: Dual viewers + Timeline */}
          <Panel defaultSize={58} minSize={40}>
            <PanelGroup direction="vertical" className="h-full">
              {/* Dual Viewers */}
              <Panel defaultSize={50} minSize={35} className="border-b border-white/10">
                <div className="grid grid-cols-2 gap-2 p-2 h-full">
                  {/* Source */}
                  <Card className="bg-white/5 border-white/10">
                    <CardContent className="p-3 h-full">
                      <div className="relative rounded-xl overflow-hidden bg-black h-full">
                        <div className="absolute top-2 left-2 text-[11px] bg-white/10 px-2 py-0.5 rounded">Source</div>
                        <video
                          ref={sourceRef}
                          src={stream ? undefined : sourceURL || undefined}
                          className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-200 ${stream ? "opacity-100" : sourceURL ? "opacity-100" : "opacity-0"}`}
                          muted playsInline controls={false}
                        />
                        {isRecording && (
                          <div className="absolute top-3 left-3 flex items-center gap-2 text-[11px] font-medium bg-red-600/90 text-white px-2 py-0.5 rounded">
                            <Dot className={`w-4 h-4 ${!isPausedRec ? "animate-pulse" : ""}`} />
                            REC {formatTime(recordElapsed)} {isPausedRec && <span className="opacity-80 ml-1">(paused)</span>}
                          </div>
                        )}
                        {countdown !== null && countdown > 0 && (
                          <div className="absolute inset-0 grid place-items-center bg-black/40">
                            <span className="text-white text-6xl font-semibold drop-shadow-lg">{countdown}</span>
                          </div>
                        )}
                      </div>
                      <div className="mt-3 flex items-center gap-2">
                        <Mic className="w-4 h-4 text-white/70" />
                        <div className={`flex-1 h-2 rounded overflow-hidden bg-white/10 ${isPausedRec ? "opacity-60" : ""}`}>
                          <div className="h-full bg-green-500 transition-[width] duration-100" style={{ width: `${Math.round(micPct)}%` }} />
                        </div>
                        <span className="text-xs text-white/60 w-8 text-right">{Math.round(micPct)}%</span>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Program */}
                  <Card className="bg-white/5 border-white/10">
                    <CardContent className="p-3 h-full">
                      <div className="relative rounded-xl overflow-hidden bg-black h-full">
                        <div className="absolute top-2 left-2 text-[11px] bg-white/10 px-2 py-0.5 rounded">Program</div>
                        <video
                          ref={programRef}
                          src={srcURL || undefined}
                          className={`absolute inset-0 w-full h-full object-contain transition-opacity duration-150 ${srcURL && !isRecording ? "opacity-100" : "opacity-0 pointer-events-none"}`}
                          onLoadedMetadata={onLoadedMetadata}
                          onEnded={() => {
                            setPlaying(false); setPosition(trimEnd);
                            if (sliderRef.current) sliderRef.current.value = String(trimEnd);
                          }}
                          playsInline controls={false}
                          style={{
                            transform: `scale(${scale}) rotate(${rotation}deg)`,
                            filter: fxToCss(fxPreset),
                            opacity:
                              edgeFade && playing && trimEnd > trimStart
                                ? (() => {
                                    const len = trimEnd - trimStart;
                                    const d = 0.75;
                                    const rel = clamp(position - trimStart, 0, len);
                                    if (rel < d) return rel / d;
                                    if (rel > len - d) return clamp((len - rel) / d, 0, 1);
                                    return 1;
                                  })()
                                : 1,
                          }}
                        />
                        {overlayText && (
                          <div className="absolute bottom-6 w-full text-center text-white/95 text-2xl font-semibold drop-shadow">
                            {overlayText}
                          </div>
                        )}

                        {/* Transport */}
                        <div className="absolute left-1/2 -translate-x-1/2 bottom-2 flex items-center gap-1 rounded-full bg-white/10 border border-white/15 px-2 py-1">
                          <Button className="h-7 w-7 p-0 grid place-items-center bg-transparent hover:bg-white/10"
                            onClick={() => { const t = clamp(position - 5, trimStart, trimEnd); setPosition(t); programRef.current && (programRef.current.currentTime = t); }}>
                            <SkipBack className="h-4 w-4" />
                          </Button>
                          {playing ? (
                            <Button className="h-8 w-8 bg-teal-500 text-black hover:bg-teal-600" onClick={onPause}><Pause className="h-4 w-4" /></Button>
                          ) : (
                            <Button className="h-8 w-8 bg-teal-500 text-black hover:bg-teal-600" onClick={onPlay}><Play className="h-4 w-4" /></Button>
                          )}
                          <Button className="h-7 w-7 p-0 grid place-items-center bg-transparent hover:bg-white/10"
                            onClick={() => { const t = clamp(position + 5, trimStart, trimEnd); setPosition(t); programRef.current && (programRef.current.currentTime = t); }}>
                            <SkipForward className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </Panel>
              <PanelResizeHandle className="h-[3px] bg-white/10" />

              {/* Timeline */}
              <Panel minSize={30}>
                <div className="p-2 h-full flex flex-col gap-2">
                  {/* Transport + Zoom */}
                  <div className="flex items-center gap-2">
                    <Button onClick={onPlay} disabled={playing || !srcURL} className="gap-2 bg-teal-600 hover:bg-teal-700">
                      <Play className="w-4 h-4" /> Play
                    </Button>
                    <Button onClick={onPause} disabled={!playing} className="gap-2 bg-white/10 hover:bg-white/15">
                      <Pause className="w-4 h-4" /> Pause
                    </Button>
                    <Button onClick={onStop} className="gap-2 bg-white/10 hover:bg-white/15">
                      <Square className="w-4 h-4" /> Stop
                    </Button>
                    <div className="ml-2 text-sm text-white/70">
                      {formatTime(position)} / {formatTime(trimEnd || effectiveDuration)}
                    </div>
                    <div className="ml-auto flex items-center gap-2 text-white/70">
                      <ChevronLeft className="w-4 h-4" />
                      <input
                        type="range"
                        min={1}
                        max={4}
                        step={1}
                        value={timelineZoom}
                        onChange={(e) => setTimelineZoom(parseInt(e.target.value))}
                        className="w-40 accent-teal-400"
                      />
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </div>

                  {/* Ruler */}
                  <div className="grid grid-cols-[80px_1fr] border-b border-white/10 bg-white/5">
                    <div className="h-8 border-r border-white/10" />
                    <div className="relative h-8 overflow-hidden">
                      <div className="absolute inset-0" style={{ transform: `scaleX(${timelineZoom})`, transformOrigin: "0 0" }}>
                        {ticks.map((t, i) => (
                          <div key={i} className="absolute" style={{ left: `${effectiveDuration ? (t / effectiveDuration) * 100 : 0}%` }}>
                            <div className="w-px h-3 bg-white/20 absolute bottom-3" />
                            <div className="absolute -translate-x-1/2 bottom-0 text-[10px] text-white/60">{formatTime(t)}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Tracks */}
                  <Card className="bg-white/5 border-white/10 flex-1">
                    <CardContent className="p-0 h-full">
                      <div className="grid grid-cols-[80px_1fr] h-full">
                        {/* Track headers */}
                        <div className="border-r border-white/10">
                          <div className="h-12 flex items-center justify-center text-xs text-white/70 bg-white/5">V1</div>
                          <div className="h-12 flex items-center justify-center text-xs text-white/70 bg-white/5 border-t border-white/10">A1</div>
                        </div>

                        {/* Lanes */}
                        <div
                          className="relative"
                          onClick={() => {
                            if (tool === "cut" && srcURL) {
                              const mid = trimStart + (trimEnd - trimStart) / 2;
                              if (position <= mid) setTrimStart(clamp(position, 0, trimEnd - MIN_GAP));
                              else setTrimEnd(clamp(position, trimStart + MIN_GAP, effectiveDuration));
                            }
                          }}
                        >
                          {/* Trim region */}
                          <div className="absolute top-0 bottom-0 bg-teal-400/10 pointer-events-none" style={{ left: `${leftPct}%`, right: `${rightPct}%` }} />

                          {/* Video lane */}
                          <div className="h-12 relative">
                            <div className="absolute top-2 bottom-2 left-0 right-0 rounded-md bg-white/10 border border-white/15">
                              <div className="h-full w-full bg-gradient-to-r from-white/10 via-white/5 to-white/10 rounded-md" />
                            </div>
                          </div>
                          {/* Audio lane */}
                          <div className="h-12 relative border-t border-white/10">
                            <div className="absolute top-2 bottom-2 left-0 right-0 rounded-md bg-green-400/10 border border-green-400/20" />
                          </div>

                          {/* Playhead */}
                          <div className="absolute top-0 bottom-0 w-px bg-teal-400 pointer-events-none"
                               style={{ left: `${effectiveDuration ? (position / effectiveDuration) * 100 : 0}%` }} />

                          {/* Trim handles */}
                          {srcURL && effectiveDuration > 0 && (
                            <>
                              <input
                                type="range" min={0} max={effectiveDuration} step={0.001} value={trimStart}
                                onChange={(e) => {
                                  const v = clamp(parseFloat(e.currentTarget.value), 0, Math.max(0, trimEnd - MIN_GAP));
                                  setTrimStart(v);
                                  if (position < v) { setPosition(v); programRef.current && (programRef.current.currentTime = v); }
                                }}
                                className="absolute inset-0 appearance-none w-full bg-transparent cursor-ew-resize pointer-events-auto"
                                style={{ mixBlendMode: "screen" }}
                              />
                              <input
                                type="range" min={0} max={effectiveDuration} step={0.001} value={trimEnd || effectiveDuration}
                                onChange={(e) => {
                                  const v = clamp(parseFloat(e.currentTarget.value),
                                    Math.min(effectiveDuration - MIN_GAP, trimStart + MIN_GAP), effectiveDuration);
                                  setTrimEnd(v);
                                  if (position > v) { setPosition(v); programRef.current && (programRef.current.currentTime = v); }
                                }}
                                className="absolute inset-0 appearance-none w-full bg-transparent cursor-ew-resize pointer-events-auto"
                                style={{ mixBlendMode: "screen" }}
                              />
                            </>
                          )}

                          {/* Playhead scrub slider */}
                          {srcURL && effectiveDuration > 0 && (
                            <input
                              ref={sliderRef} type="range"
                              min={trimStart} max={trimEnd || effectiveDuration} step={0.001} defaultValue={position}
                              onMouseDown={onSeekStart} onTouchStart={onSeekStart}
                              onChange={onSeekMove} onMouseUp={onSeekEnd} onTouchEnd={onSeekEnd}
                              className="absolute inset-0 appearance-none w-full bg-transparent cursor-pointer opacity-0 pointer-events-auto"
                            />
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </Panel>
            </PanelGroup>
          </Panel>

          <PanelResizeHandle className="w-[3px] bg-white/10" />

          {/* RIGHT: Inspector + Mixer */}
          <Panel defaultSize={24} minSize={16} maxSize={34} className="border-l border-white/10">
            <div className="h-full grid grid-rows-[1fr_220px]">
              {/* Inspector */}
              <Card className="m-2 bg-white/5 border-white/10">
                <CardContent className="p-3 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-medium text-white/80">
                    <Layers className="w-4 h-4" /> Properties
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <div className="text-xs text-white/60">Playback Speed</div>
                      <input type="range" min={0.25} max={2} step={0.25} value={playbackRate}
                             onChange={(e) => setPlaybackRate(parseFloat(e.target.value))}
                             className="w-full accent-teal-400" />
                      <div className="text-xs text-white/50">{playbackRate.toFixed(2)}x</div>
                    </div>

                    <div className="space-y-1">
                      <div className="text-xs text-white/60">Volume</div>
                      <input type="range" min={0} max={1} step={0.01} value={volume}
                             onChange={(e) => setVolume(parseFloat(e.target.value))}
                             className="w-full accent-teal-400" />
                      <div className="text-xs text-white/50">{Math.round(volume * 100)}%</div>
                    </div>

                    <div className="space-y-1">
                      <div className="text-xs text-white/60">Scale</div>
                      <input type="range" min={0.25} max={2} step={0.01} value={scale}
                             onChange={(e) => setScale(parseFloat(e.target.value))}
                             className="w-full accent-teal-400" />
                    </div>
                    <div className="space-y-1">
                      <div className="text-xs text-white/60">Rotation</div>
                      <input type="range" min={-180} max={180} step={1} value={rotation}
                             onChange={(e) => setRotation(parseFloat(e.target.value))}
                             className="w-full accent-teal-400" />
                    </div>
                  </div>

                  {/* FX & Transitions */}
                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <div className="space-y-1">
                      <div className="text-xs text-white/60">FX Preset</div>
                      <select value={fxPreset} onChange={(e) => setFxPreset(e.target.value as FxPreset)}
                              className="w-full bg-white/10 text-sm rounded px-2 py-1 outline-none">
                        <option value="none">None</option>
                        <option value="bw">Black & White</option>
                        <option value="filmic">Filmic</option>
                        <option value="warm">Warm</option>
                      </select>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-white/80">
                      <input type="checkbox" checked={edgeFade} onChange={(e) => setEdgeFade(e.target.checked)} className="accent-teal-400" />
                      Edge fade in/out (0.75s)
                    </label>
                  </div>

                  {/* Text overlay */}
                  <div className="space-y-1 pt-2">
                    <div className="text-xs text-white/60">Caption (overlay)</div>
                    <input type="text" value={overlayText} onChange={(e) => setOverlayText(e.target.value)}
                           placeholder="Type to overlay text..."
                           className="w-full px-2 py-1 rounded bg-white/10 outline-none text-sm placeholder:text-white/40" />
                  </div>

                  <div className="flex items-center justify-between text-xs text-white/60 pt-2">
                    <div>In: <span className="text-white/80">{formatTime(trimStart)}</span></div>
                    <div>Out: <span className="text-white/80">{formatTime(trimEnd || effectiveDuration)}</span></div>
                    <div>Len: <span className="text-white/80">{formatTime((trimEnd || effectiveDuration) - trimStart)}</span></div>
                  </div>
                </CardContent>
              </Card>

              {/* Mixer (real meters) */}
              <div className="border-t border-white/10 p-2 bg-white/5">
                <div className="h-8 flex items-center justify-between px-1">
                  <div className="font-medium">Mixer</div>
                  <div className="text-xs text-white/60">Master</div>
                </div>
                <div className="grid grid-cols-8 gap-3 items-end">
                  {/* A1 */}
                  <div className="grid gap-1 place-items-center">
                    <div className="h-32 w-3 bg-neutral-800 rounded-sm overflow-hidden">
                      <div className="w-full transition-[height] ease-out bg-lime-400"
                           style={{ height: `${Math.min(100, Math.max(0, a1Level * 150))}%` }} />
                    </div>
                    <div className="text-[10px]">A1</div>
                  </div>
                  {/* Master */}
                  <div className="grid gap-1 place-items-center">
                    <div className="h-32 w-3 bg-neutral-800 rounded-sm overflow-hidden">
                      <div className="w-full transition-[height] ease-out bg-lime-400"
                           style={{ height: `${Math.min(100, Math.max(0, masterLevel * 150))}%` }} />
                    </div>
                    <div className="text-[10px]">M</div>
                  </div>
                  {/* Placeholders */}
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="grid gap-1 place-items-center">
                      <div className="h-32 w-3 bg-neutral-800 rounded-sm overflow-hidden">
                        <div className="w-full bg-lime-400" style={{ height: "0%" }} />
                      </div>
                      <div className="text-[10px]">—</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Panel>
        </PanelGroup>
      </div>
    </div>
  );
}

/* EOF */
