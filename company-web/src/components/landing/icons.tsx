import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { title: string };

function Icon({ title, children, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={title}
      {...props}
    >
      <title>{title}</title>
      {children}
    </svg>
  );
}

export function ArrowRightIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon title="" aria-hidden="true" {...props}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </Icon>
  );
}
