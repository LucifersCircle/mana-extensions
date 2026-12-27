/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Inkdex; Copyright © 2026 Lucifers Circle */

import { type Option, type SortOption } from "@mana-app/types";

export const DOMAIN = "https://mangataro.org";

// The most chapters the API returns per request
export const CHAPTERS_PAGE_SIZE = 500;

export const FEEDS: Record<string, { path: string; params: Record<string, string | number> }> = {
  "popular-chapters": { path: "popular-chapters", params: { period: "today", limit: 15 } },
  reading: { path: "manga-status-slider", params: { status: "reading", limit: 15 } },
  "followed-new": { path: "most-followed-new-manga", params: { period: "7d", limit: 15 } },
  followed: { path: "most-followed-manga", params: { period: "today", limit: 15 } },
};

export const SORT_OPTIONS: SortOption[] = [
  { id: "post_desc", title: "Latest Updates", isDefault: true },
  { id: "post_asc", title: "Oldest Updates" },
  { id: "release_desc", title: "Newest Release" },
  { id: "release_asc", title: "Oldest Release" },
  { id: "title_asc", title: "Title A–Z" },
  { id: "title_desc", title: "Title Z–A" },
  { id: "popular_desc", title: "Most Popular" },
  { id: "popular_asc", title: "Least Popular" },
];

export const GENRE_MATCH_OPTIONS: Option[] = [
  { id: "any", title: "Any selected tag" },
  { id: "all", title: "All selected tags" },
];

export const LANGUAGES: Record<string, string> = {
  en: "en_US",
  "pt-br": "pt_BR",
};

export const TIME_UNITS: Record<string, number> = {
  sec: 1000,
  min: 60 * 1000,
  hour: 60 * 60 * 1000,
  day: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  month: 30 * 24 * 60 * 60 * 1000,
  year: 365 * 24 * 60 * 60 * 1000,
};

export type Filters = {
  genres?: Option[];
  types?: Option[];
  statuses?: Option[];
  years?: Option[];
  genreMatchMode?: Option;
};

export type FilterOptions = {
  genres: Option[];
  types: Option[];
  statuses: Option[];
  years: Option[];
};

export type SearchItem = {
  title: string;
  url: string;
  cover: string;
  type: string;
};

export type FeedManga = {
  title: string;
  permalink: string;
  cover: string | null;
  manga_type: string;
};

export type FeedChapter = {
  chapter_number: string;
  manga_title: string;
  manga_url: string;
  cover: string | null;
  manga_type: string;
};

export type FeedResponse = {
  manga?: FeedManga[];
  chapters?: FeedChapter[];
};

export type ComicSeries = {
  "@type": string;
  image?: string;
  author?: { name?: string };
  genre?: string;
  status?: string;
};

export type ChaptersResponse = {
  chapters?: {
    id: string;
    chapter: string;
    title: string | null;
    date: string;
    chapter_type: string;
    group_id: string | null;
    group_name: string | null;
    language: string;
    url: string;
  }[];
  has_more?: boolean;
  message?: string;
};

export type ChapterContentResponse = {
  images?: string[];
  message?: string;
};
