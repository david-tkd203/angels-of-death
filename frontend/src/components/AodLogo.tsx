interface AodLogoProps {
  size?: number;
  className?: string;
}

/**
 * Official Angels of Death MC transparent emblem asset.
 */
export function AodLogo({ size = 44, className = "" }: AodLogoProps) {
  return (
    <img
      src="/aod-logo.png"
      alt="Angels of Death MC"
      width={size}
      height={size}
      className={className}
      draggable={false}
      style={{
        width: size,
        height: size,
        objectFit: "contain",
        display: "block",
        filter: "drop-shadow(0 0 12px rgba(220, 38, 38, 0.22))",
      }}
    />
  );
}
