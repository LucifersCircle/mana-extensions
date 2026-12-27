/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */

import { HttpClient } from "@mana-app/types";

import { DOMAIN } from "./models";

export const client = new HttpClient()
  .setRateLimit(3, 1000)
  .addHeader("Referer", `${DOMAIN}/`)
  // Clients that the website takes for a bot get an error instead of a web page with this
  .addHeader("Accept", "application/json")
  .addResponseInterceptor((response) => response.requireOk());

export const imageClient = new HttpClient().addHeader("Referer", `${DOMAIN}/`);
