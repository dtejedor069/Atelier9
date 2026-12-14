interface Props {
  name: string;
  url?: string;
  size?: number;
}

export default function Avatar({ name, url, size = 44 }: Props) {
  return url ? (
    <img className="avatar" src={url} alt={name} style={{ width: size, height: size }} />
  ) : (
    <span
      className="avatar placeholder"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
      aria-label={name}
    >
      {name.charAt(0)}
    </span>
  );
}
