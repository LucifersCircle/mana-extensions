/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */
/* Copyright 2024 Paperback Community. Adapted from the MIT-licensed code by nicartjay and
 * keiyoushi, see THIRD_PARTY_NOTICES.md */

import { type Option, type SortOption } from "@mana-app/types";

export const DOMAIN = "https://genztoons.net";

// The most titles the website returns per request
export const PAGE_SIZE = 20;

export const SORT_OPTIONS: SortOption[] = [
  { id: "latest", title: "Latest", isDefault: true },
  { id: "trending", title: "Trending" },
  { id: "popular", title: "Popular" },
  { id: "views", title: "Most Viewed" },
  { id: "rating", title: "Top Rated" },
  { id: "az", title: "A–Z" },
  { id: "za", title: "Z–A" },
];

export const STATUS_OPTIONS: Option[] = [
  { id: "ongoing", title: "Ongoing" },
  { id: "completed", title: "Completed" },
];

export const TYPE_OPTIONS: Option[] = [
  { id: "manhwa", title: "Manhwa" },
  { id: "manhua", title: "Manhua" },
  { id: "mangatoon", title: "Mangatoon" },
  { id: "manga", title: "Manga" },
];

export type Filters = {
  genres?: Option[];
  status?: Option;
  type?: Option;
};

export type SearchResponse = {
  html: string;
  has_more: boolean;
};

export type ChaptersResponse = {
  rows_html: string;
};
