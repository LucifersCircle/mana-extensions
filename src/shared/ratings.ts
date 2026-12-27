/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */

import { type Highlight, type SourceContext } from "@mana-app/types";

// Mana passes the ratings that the user allows, and leaves the filtering to the extension
export function filterByRating(
  items: Highlight[],
  context: SourceContext | undefined,
): Highlight[] {
  const allowed = context?.allowedContentRatings;
  if (!allowed) return items;

  return items.filter(
    ({ contentRating }) => contentRating !== undefined && allowed.includes(contentRating),
  );
}
