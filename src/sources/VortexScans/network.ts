/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */

import { CloudflareError, HttpClient } from "@mana-app/types";

import { DOMAIN } from "./models";

export const client = new HttpClient()
  .setRateLimit(3, 1000)
  .addHeader("Referer", `${DOMAIN}/`)
  .addResponseInterceptor(async (response) => {
    // vShield answers with status 200 and a challenge page
    if ((await response.requireOk().text()).includes("vShield")) {
      throw new CloudflareError(response.request.url);
    }

    return response;
  });

export const imageClient = new HttpClient().addHeader("Referer", `${DOMAIN}/`);
