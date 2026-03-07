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
  const fontSize = Math.max(size * 0.35, 11);
  const dotSize = Math.max(size * 0.24, 8);

  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      {resolvedSrc ? (
        <img
          src={resolvedSrc}
          alt={name}
          style={{
            width: "100%",
            height: "100%",
            borderRadius: "50%",
            objectFit: "cover",
            border: "2px solid var(--echo-glass-border)"
          }}
        />
      ) : (
        <div
          style={{
            width: "100%",
            height: "100%",
            borderRadius: "50%",
            background: "linear-gradient(135deg, rgba(34,211,238,0.15), rgba(99,102,241,0.15))",
            color: "var(--echo-accent)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 700,
            fontSize,
            letterSpacing: "0.02em",
            border: "2px solid var(--echo-glass-border)"
          }}
        >
          {initials || "?"}
        </div>
      )}
      {online && (
        <span
          style={{
            position: "absolute",
            bottom: size > 44 ? 2 : 0,
            right: size > 44 ? 2 : 0,
            width: dotSize,
            height: dotSize,
            background: "var(--echo-online)",
            borderRadius: "50%",
            border: `2px solid var(--echo-bg)`,
            animation: "echo-online-ring 2s ease-in-out infinite"
          }}
        />
      )}
    </div>
  );
};

export default Avatar;
