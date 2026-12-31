export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");

/** The customer's photo, or their initials when the account has none. */
export function CustomerAvatar({ name, image, size = "h-12 w-12" }: { name: string; image: string | null; size?: string }) {
  if (image) {
    // Account photos can come from any provider, so they are not routed through next/image.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={image} alt="" referrerPolicy="no-referrer" className={`${size} shrink-0 rounded-full object-cover`} />;
  }
  return (
    <span aria-hidden="true" className={`${size} flex shrink-0 items-center justify-center rounded-full bg-orange-100 text-sm font-semibold text-orange-800`}>
      {initials(name)}
    </span>
  );
}
