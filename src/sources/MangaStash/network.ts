/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */

import { CloudflareError, HttpClient, type HttpResponse } from "@mana-app/types";

import { DOMAIN } from "./models";

export const client = new HttpClient()
  .setRateLimit(3, 1000)
  .addHeader("Referer", `${DOMAIN}/`)
  .addResponseInterceptor((response) => response.requireOk());

export const imageClient = new HttpClient()
  .addHeader("Referer", `${DOMAIN}/`)
  .addResponseInterceptor((response) => response.requireOk());

export const pageClient = new HttpClient()
  .addHeader("Referer", `${DOMAIN}/`)
  .addResponseInterceptor((response) => {
    if (isBlankPage(response.requireOk())) {
      throw new Error("The website refused to load the page, reopen the chapter to verify again");
    }

    return response;
  });

// The website only serves pages after a check in the browser, which gives access for a limited
// time. The user opens the chapter in the app's browser, as with a Cloudflare challenge.
export async function requirePageAccess(chapterUrl: string, pageUrl: string): Promise<void> {
  if (isBlankPage(await imageClient.get(pageUrl))) throw new CloudflareError(chapterUrl);
}

// Without valid access the website answers with a blank GIF instead of the page
function isBlankPage(response: HttpResponse): boolean {
  return response.headers.get("content-type")?.startsWith("image/gif") ?? false;
}
