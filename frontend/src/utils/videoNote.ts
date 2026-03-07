export interface VideoNoteMessageData {
  type: "video_note";
  url: string;
  duration: number;
}

export const isVideoNoteMessage = (content: string): boolean => {
  try {
    const parsed = JSON.parse(content) as unknown;
    return (
      typeof parsed === "object" &&
      parsed !== null &&
      (parsed as { type?: string }).type === "video_note"
    );
  } catch {
    return false;
  }
};

export const parseVideoNoteMessage = (content: string): VideoNoteMessageData | null => {
  try {
    const parsed = JSON.parse(content) as unknown;
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      (parsed as { type?: string }).type === "video_note" &&
      typeof (parsed as { url?: unknown }).url === "string"
    ) {
      const obj = parsed as { type: string; url: string; duration?: number };
      return {
        type: "video_note",
        url: obj.url,
        duration: typeof obj.duration === "number" ? obj.duration : 0
      };
    }
  } catch {
    // ignore
  }
  return null;
};
