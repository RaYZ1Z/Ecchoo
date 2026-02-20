export interface FileMessageData {
  type: "file";
  url: string;
  filename: string;
  size?: number;
  mime_type?: string;
}

export const isFileMessage = (content: string): boolean => {
  try {
    const parsed = JSON.parse(content) as unknown;
    return typeof parsed === "object" && parsed !== null && (parsed as { type?: string }).type === "file";
  } catch {
    return false;
  }
};

export const parseFileMessage = (content: string): FileMessageData | null => {
  try {
    const parsed = JSON.parse(content) as unknown;
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      (parsed as { type?: string }).type === "file" &&
      typeof (parsed as { url?: unknown }).url === "string"
    ) {
      const obj = parsed as { type: string; url: string; filename?: string; size?: number; mime_type?: string };
      return {
        type: "file",
        url: obj.url,
        filename: obj.filename ?? "file",
        size: obj.size,
        mime_type: obj.mime_type
      };
    }
  } catch {
    // ignore
  }
  return null;
};

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const formatAttachmentSize = (bytes?: number): string =>
  bytes != null ? formatFileSize(bytes) : "";
