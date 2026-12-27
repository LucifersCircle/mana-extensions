/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */

import {
  ContentRating,
  PublicationStatus,
  ReadingMode,
  staff,
  type Chapter,
  type ChapterPage,
  type Content,
  type PagedSearchResult,
} from "@mana-app/types";

import { DOMAIN, type EpisodeResponse, type WorkListResponse, type WorkResponse } from "./models";

export function parseWorkList({ items, total, page, size }: WorkListResponse): PagedSearchResult {
  if (!items) throw new Error("No titles found in the list response");

  return {
    results: items.map((work) => {
      if (!work.id || !work.title) throw new Error("Title without an ID or name in the list");

      return {
        id: work.id.toString(),
        title: work.title,
        cover: work.thumbUrl || work.coverUrl || "",
        contentRating: parseContentRating(work.adult),
        webUrl: `${DOMAIN}/manhwa/${work.id}`,
      };
    }),
    isLastPage: (page + 1) * size >= total,
  };
}

export function parseContent(response: WorkResponse): Content {
  const { item: work, synopsis } = response;
  if (!work?.title) throw new Error("No title found in the details response");

  return {
    title: work.title,
    cover: work.cover_url ?? "",
    summary: synopsis?.trim(),
    contentRating: parseContentRating(work.adult),
    status:
      work.status_code === "COMPLETED" ? PublicationStatus.COMPLETED : PublicationStatus.ONGOING,
    recommendedPanelMode: ReadingMode.PAGED_MANGA,
    tags: (work.genres ?? "")
      .split(",")
      .map((genre) => genre.trim())
      .filter((genre) => genre !== "")
      .map((genre) => ({ id: encodeURIComponent(genre), title: genre })),
    additionalInfo: work.author
      ? [
          staff.section({
            id: "staff",
            title: "Staff",
            hasMore: false,
            items: [
              staff.item({
                id: encodeURIComponent(work.author),
                title: work.author,
                subtitle: "Author",
              }),
            ],
          }),
        ]
      : [],
    webUrl: `${DOMAIN}/manhwa/${work.id}`,
    chapters: parseChapters(response),
  };
}

export function parseChapters({ item: work, episodes }: WorkResponse): Chapter[] {
  if (!work || !episodes) throw new Error("No chapters found in the details response");

  // The newest chapter is first, and chapters that are still being uploaded don't have pages yet
  return episodes
    .filter((episode) => episode.ready !== false)
    .reverse()
    .map((episode, index) => {
      if (!episode.id || typeof episode.number !== "number") {
        throw new Error("Chapter without an ID or number in the details response");
      }

      // Such as "<title> 3화", "3화 <chapter title>", and "<title> 1-2화 - 마나토끼 미리보기", of
      // which the last part is a leftover from another website
      const label = episode.title
        .replace(work.title, "")
        .replace(/ - 마나토끼 미리보기$/, "")
        .trim();
      const title = label.match(`^(?:.*[^\\d.-])?${episode.number}화(.*)$`)?.[1] ?? label;

      return {
        chapterId: episode.id.toString(),
        number: episode.number,
        index,
        volume: 0,
        title: title.trim() || undefined,
        language: "ko_KR",
        date: new Date(episode.published_at),
        webUrl: `${DOMAIN}/manhwa/${work.id}/${episode.id}`,
      };
    });
}

export function parseChapterPages({ item }: EpisodeResponse): ChapterPage[] {
  const pages = (item?.body ?? [])
    .filter(({ kind }) => kind === "image")
    .map(({ url }) => ({ url }));
  if (pages.length === 0) throw new Error("No pages found in the chapter response");

  return pages;
}

// The website only labels adult titles
function parseContentRating(adult: boolean): ContentRating {
  return adult ? ContentRating.EXPLICIT : ContentRating.SUGGESTIVE;
}
