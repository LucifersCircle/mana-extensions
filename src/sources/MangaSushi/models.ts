/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */

import { type Chapter, type Highlight, type Option, type SortOption } from "@mana-app/types";

export const DOMAIN = "https://mangasushi.org";

// Search results are always split into pages of this size
export const PAGE_SIZE = 12;

export const SORT_OPTIONS: SortOption[] = [
  { id: "relevance", title: "Relevance", isDefault: true },
  { id: "latest", title: "Latest" },
  { id: "alphabet", title: "A-Z" },
  { id: "rating", title: "Rating" },
  { id: "trending", title: "Trending" },
  { id: "views", title: "Most Views" },
  { id: "new-manga", title: "New" },
];

export const CONDITION_OPTIONS: Option[] = [
  { id: "or", title: "OR (having one of selected genres)" },
  { id: "and", title: "AND (having all selected genres)" },
];

export const STATUS_OPTIONS: Option[] = [
  { id: "on-going", title: "OnGoing" },
  { id: "end", title: "Completed" },
  { id: "canceled", title: "Canceled" },
  { id: "on-hold", title: "On Hold" },
  { id: "upcoming", title: "Upcoming" },
];

export const ADULT_OPTIONS: Option[] = [
  { id: "all", title: "All" },
  { id: "0", title: "None adult content" },
  { id: "1", title: "Only adult content" },
];

export type Filters = {
  genres?: Option[];
  condition?: Option;
  author?: string;
  artist?: string;
  release?: string;
  status?: Option[];
  adult?: Option;
};

export type ParsedSearchResults = {
  items: Highlight[];
  total: number;
};

export type ParsedChapter = Omit<Chapter, "index">;
