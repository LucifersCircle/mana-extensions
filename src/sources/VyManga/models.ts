/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Inkdex; Copyright © 2026 Lucifers Circle */
/* Adapted from the VyManga extension by Popmango, see THIRD_PARTY_NOTICES.md */

import { type ExcludableMultiSelectProp, type Option, type SortOption } from "@mana-app/types";

export const DOMAIN = "https://mangavyvy.net";

export const SORT_OPTIONS: SortOption[] = [
  {
    id: "updated_at",
    title: "Latest Updates",
    isDefault: true,
    isOrderable: true,
    defaultAscending: false,
  },
  { id: "viewed", title: "Most Viewed", isOrderable: true, defaultAscending: false },
  { id: "scored", title: "Top Rated", isOrderable: true, defaultAscending: false },
  { id: "created_at", title: "Newest", isOrderable: true, defaultAscending: false },
];

export const STATUS_OPTIONS: Option[] = [
  { id: "0", title: "Ongoing" },
  { id: "1", title: "Completed" },
];

export const TITLE_MATCH_OPTIONS: Option[] = [
  { id: "0", title: "Contains" },
  { id: "1", title: "Begins with" },
  { id: "2", title: "Ends with" },
];

export const TIME_UNITS: Record<string, number> = {
  second: 1000,
  minute: 60 * 1000,
  hour: 60 * 60 * 1000,
  day: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  month: 30 * 24 * 60 * 60 * 1000,
  year: 365 * 24 * 60 * 60 * 1000,
};

export type Filters = {
  genres?: ExcludableMultiSelectProp;
  searchType?: Option;
  searchDescription?: boolean;
  author?: string;
  status?: Option;
};
