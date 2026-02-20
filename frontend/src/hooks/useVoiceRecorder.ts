import { useCallback, useRef, useState } from "react";

const formatDuration = (sec: number): string => {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
};

interface UseVoiceRecorderOptions {
  onResult: (blob: Blob, durationSec: number) => void;
  onError?: (err: Error) => void;
}

export const useVoiceRecorder = ({ onResult, onError }: UseVoiceRecorderOptions) => {
  const [isRecording, setIsRecording] = useState(false);
  const [duration, setDuration] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const durationRef = useRef(0);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  const stopTimer = useCallback(() => {
    if (timerRef.current != null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const start = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        stopStream();
        stopTimer();
        const chunks = chunksRef.current;
        chunksRef.current = [];
        if (chunks.length > 0) {
          const blob = new Blob(chunks, { type: mimeType });
          onResultRef.current(blob, durationRef.current);
        }
      };

      recorder.start(250);
      setIsRecording(true);
      setDuration(0);
      durationRef.current = 0;
      const startTime = Date.now();
      timerRef.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - startTime) / 1000);
        durationRef.current = sec;
        setDuration(sec);
      }, 200);
    } catch (err) {
      onError?.(err instanceof Error ? err : new Error("Failed to record"));
    }
  }, [onError, stopStream, stopTimer]);

  const stop = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state === "recording") {
      recorder.requestData();
      recorder.stop();
      mediaRecorderRef.current = null;
    }
    setIsRecording(false);
  }, []);

  const cancel = useCallback(() => {
    stop();
    stopStream();
    stopTimer();
    chunksRef.current = [];
    setDuration(0);
  }, [stop, stopStream, stopTimer]);

  return {
    isRecording,
    duration,
    durationFormatted: formatDuration(duration),
    start,
    stop,
    cancel
  };
};
