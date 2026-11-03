import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatDocumentCount(count: number): string {
  return `${count} ${count === 1 ? "document" : "documents"}`;
}
