/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */
/* Copyright © 2026 Inkdex. Adapted from madara-extensions, see THIRD_PARTY_NOTICES.md */

import { HttpClient } from "@mana-app/types";

import { DOMAIN } from "./models";

export const client = new HttpClient()
  .setRateLimit(3, 1000)
  .addHeader("Referer", `${DOMAIN}/`)
  .addResponseInterceptor((response) => response.requireOk());

export const imageClient = new HttpClient().addHeader("Referer", `${DOMAIN}/`);
