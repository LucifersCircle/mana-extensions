/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Inkdex; Copyright © 2026 Lucifers Circle */

import { encodeUTF8, HttpClient, Key } from "@mana-app/types";

import { DOMAIN } from "./models";

export const client = new HttpClient()
  .setRateLimit(3, 1000)
  .addHeader("Referer", `${DOMAIN}/`)
  .addResponseInterceptor((response) => response.requireOk());

export const imageClient = new HttpClient().addHeader("Referer", `${DOMAIN}/`);

// The website sends the first half of an MD5 hash of the current time with every chapter list
export async function createChaptersToken(): Promise<{ _t: string; _ts: string }> {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const hour = new Date().toISOString().slice(0, 13).replace(/\D/g, "");
  const input = `${timestamp}mng_ch_${hour}`;

  // The key derived from a passphrase and salt is the MD5 hash of both, one after the other
  const { key } = await Key.fromPassphrase(input.slice(0, -8), encodeUTF8(input.slice(-8)), {
    keySize: 16,
  });
  const hash = Array.from(key, (byte) => byte.toString(16).padStart(2, "0")).join("");

  return { _t: hash.slice(0, 16), _ts: timestamp };
}
