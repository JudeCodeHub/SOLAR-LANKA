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

export function StorefrontIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon title="Public company profile" {...props}>
      <path d="M4 10V6l2-3h12l2 3v4" />
      <path d="M4 10a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0" />
      <path d="M5 10v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9" />
      <path d="M9 20v-5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v5" />
    </Icon>
  );
}

export function MessageIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon title="Enquiries inbox and quoting" {...props}>
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z" />
      <path d="M7 8h10M7 12h6" />
    </Icon>
  );
}

export function RouteIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon title="Site visits and installation tracking" {...props}>
      <circle cx="5" cy="19" r="2" />
      <circle cx="19" cy="5" r="2" />
      <path d="M5 17V9a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4v6a4 4 0 0 0 4 4" />
    </Icon>
  );
}

export function TeamIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon title="Team and support cases" {...props}>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20v-1a6 6 0 0 1 12 0v1" />
      <circle cx="17.5" cy="9.5" r="2.25" />
      <path d="M15.5 14.25a4.5 4.5 0 0 1 6 4.25V20" />
    </Icon>
  );
}

export function CheckIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon title="Included" {...props}>
      <path d="M5 13l4 4L19 7" />
    </Icon>
  );
}

export function ArrowRightIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <Icon title="" aria-hidden="true" {...props}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </Icon>
  );
}
