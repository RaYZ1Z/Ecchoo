import { resolveMediaUrl } from "../services/api";

interface AvatarProps {
  src?: string | null;
  name: string;
  size?: number;
  online?: boolean;
}

const Avatar = ({ src, name, size = 40, online = false }: AvatarProps) => {
  const initials = name
    .split(" ")
    .map((part) => part.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const resolvedSrc = resolveMediaUrl(src);

  return (
    <div style={{ position: "relative", width: size, height: size }}>
      {resolvedSrc ? (
        <img
          src={resolvedSrc}
          alt={name}
          style={{
            width: "100%",
            height: "100%",
            borderRadius: "50%",
            objectFit: "cover",
            border: "2px solid rgba(148, 163, 184, 0.2)"
          }}
        />
      ) : (
        <div
          style={{
            width: "100%",
            height: "100%",
            borderRadius: "50%",
            background: "rgba(59, 130, 246, 0.15)",
            color: "#60a5fa",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 600
          }}
        >
          {initials || "?"}
        </div>
      )}
      {online && (
        <span
          style={{
            position: "absolute",
            bottom: 2,
            right: 2,
            width: size * 0.25,
            height: size * 0.25,
            background: "#34d399",
            borderRadius: "50%",
            border: "2px solid #1f2937"
          }}
        />
      )}
    </div>
  );
};

export default Avatar;
