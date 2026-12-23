"use client";

import { createContext, use } from "react";

/** Kunci publik Web Push situs ini; `null` = perangkat belum bisa didaftarkan. */
export const PushKeyContext = createContext<string | null>(null);

export const usePushKey = () => use(PushKeyContext);
