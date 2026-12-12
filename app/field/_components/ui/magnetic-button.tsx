"use client";

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { useMagnetic } from "./use-magnetic";

export type ButtonVariant = "primary" | "secondary" | "success" | "danger" | "ghost";

interface StyleProps {
  variant?: ButtonVariant;
  size?: "md" | "lg";
  block?: boolean;
  strength?: number;
}

function classes({ variant = "primary", size = "md", block = false }: StyleProps, extra = "") {
  return ["mbtn", `mbtn--${variant}`, size === "lg" && "mbtn--lg", block && "mbtn--block", extra].filter(Boolean).join(" ");
}

type MagneticButtonProps = StyleProps & ComponentProps<"button">;

export function MagneticButton({ variant, size, block, strength = 0.3, className = "", type = "button", ...props }: MagneticButtonProps) {
  const ref = useMagnetic<HTMLButtonElement>(strength);
  return <button ref={ref} type={type} className={classes({ variant, size, block }, className)} {...props} />;
}

type MagneticLinkProps = StyleProps & { href: string; className?: string; children: ReactNode; "aria-label"?: string };

export function MagneticLink({ variant, size, block, strength = 0.3, className = "", href, children, ...props }: MagneticLinkProps) {
  const ref = useMagnetic<HTMLAnchorElement>(strength);
  return (
    <Link ref={ref} href={href} className={classes({ variant, size, block }, className)} {...props}>
      {children}
    </Link>
  );
}
