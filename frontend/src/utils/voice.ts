export interface VoiceMessageData {
  type: "voice";
  data: string; // data:audio/webm;base64,...
  duration: number; // seconds
}

export const isVoiceMessage = (content: string): boolean => {
  try {
    const parsed = JSON.parse(content) as unknown;
    return typeof parsed === "object" && parsed !== null && (parsed as { type?: string }).type === "voice";
  } catch {
    return false;
  }
};

export const parseVoiceMessage = (content: string): VoiceMessageData | null => {
  try {
    const parsed = JSON.parse(content) as unknown;
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      (parsed as { type?: string }).type === "voice" &&
      typeof (parsed as { data?: unknown }).data === "string"
    ) {
      const obj = parsed as { type: string; data: string; duration?: number };
      return {
        type: "voice",
        data: obj.data,
        duration: typeof obj.duration === "number" ? obj.duration : 0
      };
    }
  } catch {
    // ignore
  }
  return null;
};
