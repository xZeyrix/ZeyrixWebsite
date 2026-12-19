import type { ReactNode } from "react";
import Link from "next/link";

type ButtonLinkProps = {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "dark";
  className?: string;
};

const variants = {
  primary: "bg-primary text-background hover:bg-primary-hover",
  secondary: "border border-primary text-primary hover:bg-primary-surface",
  dark: "bg-background text-foreground hover:bg-surface",
} as const;

/** A link that looks like a button; the target is a path of the site, with the locale already in it. */
export function ButtonLink({ href, children, variant = "primary", className = "" }: ButtonLinkProps) {
  return (
    <Link
      href={href}
      className={`inline-flex h-13 items-center justify-center rounded-lg px-6 text-btn transition ${variants[variant]} ${className}`}
    >
      {children}
    </Link>
  );
}
