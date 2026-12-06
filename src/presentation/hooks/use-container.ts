"use client";
import { useLocale } from "next-intl";
import { clientContainer } from "@/di/client";

/** Use cases bound to the browser API client (through the BFF). */
export function useContainer() {
  return clientContainer(useLocale());
}
