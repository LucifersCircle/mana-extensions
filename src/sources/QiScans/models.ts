/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Inkdex; Copyright © 2026 Lucifers Circle */

import { type Option, type SortOption } from "@mana-app/types";

export const DOMAIN = "https://qimanhwa.com";
export const DOMAIN_API = "https://api.qimanhwa.com/api/v1";

export const PAGE_SIZE = 20;
export const CHAPTERS_PAGE_SIZE = 30;

export const SECTIONS = [
  { id: "banners", title: "Featured" },
  { id: "popular", title: "Popular Today" },
  { id: "pinned", title: "Pinned" },
  { id: "newSeries", title: "New Series" },
  { id: "editorsPick", title: "Editor's Pick" },
];

export const SORT_OPTIONS: SortOption[] = [
  { id: "latest", title: "Latest Updated", isDefault: true },
  { id: "newest", title: "Newest" },
  { id: "popular", title: "Popular" },
  { id: "alphabetical", title: "Alphabetical" },
];

export const STATUS_OPTIONS: Option[] = [
  { id: "ONGOING", title: "Ongoing" },
  { id: "COMPLETED", title: "Completed" },
  { id: "HIATUS", title: "Hiatus" },
  { id: "DROPPED", title: "Dropped" },
];

export const TYPE_OPTIONS: Option[] = [
  { id: "MANGA", title: "Manga" },
  { id: "MANHWA", title: "Manhwa" },
  { id: "MANHUA", title: "Manhua" },
];

export type Filters = {
  genres?: Option;
  status?: Option;
  type?: Option;
};

export type Genre = {
  id: number;
  slug: string;
  name: string;
};

export type Series = {
  slug: string;
  title: string;
  cover?: string;
  type: string;
  status: string;
  // Set on advertisements, which are listed between the titles
  redirectUrl?: string | null;
};

export type SeriesDetails = Series & {
  alternativeTitles?: string | null;
  description?: string | null;
  author?: string | null;
  artist?: string | null;
  genres?: { id: number; name: string }[];
};

export type HomeResponse = Record<string, Series[]>;

export type SeriesListResponse = {
  data: Series[];
};

export type ChaptersResponse = {
  data: {
    slug: string;
    number: number;
    title: string | null;
    createdAt: string;
    isFree: boolean;
  }[];
  next: number | null;
};

export type ChapterResponse = {
  images: { url: string; order: number }[];
};
