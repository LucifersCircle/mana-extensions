/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */

import { type ExcludableMultiSelectProp, type Option, type SortOption } from "@mana-app/types";

export const DOMAIN = "https://vortexscans.org";
export const DOMAIN_API = "https://api.vortexscans.org/api";

export const PAGE_SIZE = 48;
// The most chapters the API returns per request
export const CHAPTERS_PAGE_SIZE = 500;

export const SORT_OPTIONS: SortOption[] = [
  {
    id: "lastChapterAddedAt",
    title: "Latest Chapters",
    isDefault: true,
    isOrderable: true,
    defaultAscending: false,
  },
  { id: "totalViews", title: "Most Popular", isOrderable: true, defaultAscending: false },
  { id: "createdAt", title: "Date Added", isOrderable: true, defaultAscending: false },
  { id: "postTitle", title: "Alphabetical", isOrderable: true, defaultAscending: true },
];

export const STATUS_OPTIONS: Option[] = [
  { id: "ONGOING", title: "Ongoing" },
  { id: "COMPLETED", title: "Completed" },
  { id: "CANCELLED", title: "Cancelled" },
  { id: "DROPPED", title: "Dropped" },
  { id: "MASS_RELEASED", title: "Mass Released" },
  { id: "COMING_SOON", title: "Coming Soon" },
  { id: "HIATUS", title: "Hiatus" },
];

export const TYPE_OPTIONS: Option[] = [
  { id: "MANHWA", title: "Manhwa" },
  { id: "MANHUA", title: "Manhua" },
  { id: "MANGA", title: "Manga" },
  { id: "SPANISH", title: "Spanish" },
  { id: "RUSSIAN", title: "Russian" },
];

export type Filters = {
  genres?: ExcludableMultiSelectProp;
  status?: Option;
  type?: Option;
};

export type Genre = {
  id: number;
  name: string;
};

export type Post = {
  id: number;
  slug: string;
  postTitle: string;
  featuredImage: string | null;
  isNovel?: boolean;
  seriesType: string;
  genres: Genre[];
  chapters?: { number: number }[];
  _count?: { chapters: number };
};

export type PostsResponse = {
  posts: Post[];
  totalCount: number;
};

export type CollectionsResponse = {
  collections: { slug: string; title: string }[];
};

export type CollectionResponse = {
  collection: { works: { post: Post }[] };
};

export type PostDetails = Post & {
  postContent: string | null;
  alternativeTitles: string | null;
  author: string | null;
  artist: string | null;
  seriesStatus: string;
  contentRating: string | null;
};

export type PostResponse = {
  post: PostDetails | null;
};

export type ChaptersResponse = {
  post: {
    chapters: {
      id: number;
      slug: string;
      number: number;
      title: string | null;
      createdAt: string;
      isLocked: boolean;
      mangaPost: { slug: string };
    }[];
  };
  totalChapterCount: number;
};
