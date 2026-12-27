/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */
/* Copyright © 2026 Inkdex. Adapted from madara-extensions, see THIRD_PARTY_NOTICES.md */

import { SectionStyle, type Option, type PageSection, type SortOption } from "@mana-app/types";

export const DOMAIN = "https://gourmetsupremacy.com";

// The IDs are the tags of the website
export const SECTIONS: PageSection[] = [
  { id: "manga", title: "Manga", style: SectionStyle.SimpleSingleRow },
  { id: "manhwa", title: "Manhwa", style: SectionStyle.SimpleSingleRow },
  { id: "manhua", title: "Manhua", style: SectionStyle.SimpleSingleRow },
];

export const SORT_OPTIONS: SortOption[] = [
  { id: "latest", title: "Latest Updated", isDefault: true },
  { id: "new-manga", title: "New" },
  { id: "alphabet", title: "A–Z" },
  { id: "views", title: "Most Viewed" },
];

export type Filters = {
  genres?: Option;
};

export type EncryptedPages = {
  ct: string;
  s: string;
};
