import { site } from "./base";
import React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
import { clsx } from "clsx";
import { X } from "lucide-react";
const button = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors disabled:opacity-40",
  {
    variants: {
      variant: {
        primary: "primary",
        ghost: "ghost",
        danger: "danger",
        plain: "plain",
      },
    },
    defaultVariants: { variant: "plain" },
  },
);
export function Button({
  variant,
  className,
  asChild,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "danger" | "plain";
  asChild?: boolean;
}) {
  const El = asChild ? Slot : "button";
  return (
    <El
      type={asChild ? undefined : "button"}
      className={twMerge(clsx(button({ variant }), className))}
      {...rest}
    />
  );
}
export function Field({
  label,
  value,
  onChange,
  area = false,
  ...rest
}: {
  label: string;
  value?: string;
  onChange: (value: string) => void;
  area?: boolean;
  id?: string;
  onPaste?: React.ClipboardEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  placeholder?: string;
  disabled?: boolean;
  type?: string;
}) {
  const El = area ? "textarea" : "input";
  return (
    <label>
      {label}
      <El
        {...rest}
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = React.useRef<HTMLDialogElement>(null);
  React.useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-label={title}
    >
      <div className="bar">
        <h2>{title}</h2>
        <Button variant="ghost" aria-label="Închide" onClick={close}>
          <X />
        </Button>
      </div>
      {children}
    </dialog>
  );
}
export { slugify } from "../shared/model";
export async function api(cmd: string, data?: any) {
  const res = await fetch(
    site("/admin/api/") + cmd,
    data === undefined
      ? {}
      : {
          method: "POST",
          headers: {
            "Content-Type":
              data instanceof Blob ? data.type : "application/json",
          },
          body: data instanceof Blob ? data : JSON.stringify(data),
        },
  );
  if (!res.headers.get("content-type")?.includes("application/json"))
    throw Error(
      "Sesiune expirată sau serviciu indisponibil. Reîncarcă pagina.",
    );
  const result = (await res.json()) as any;
  if (!res.ok)
    throw Object.assign(Error(result.error || "Eroare de salvare."), {
      status: res.status,
    });
  return result;
}
export type Run = (cmd: string, data: any, success?: string) => Promise<any>;
export function toggle<T>(values: T[], item: T) {
  return values.includes(item)
    ? values.filter((v) => v !== item)
    : [...values, item];
}
