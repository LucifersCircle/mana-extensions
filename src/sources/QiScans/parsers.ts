/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Inkdex; Copyright © 2026 Lucifers Circle */

import {
  ContentRating,
  ContentType,
  PublicationStatus,
  ReadingMode,
  staff,
  type Chapter,
  type ChapterPage,
  type Content,
  type Highlight,
  type Option,
} from "@mana-app/types";
import * as cheerio from "cheerio";

import {
  DOMAIN,
  STATUS_OPTIONS,
  TYPE_OPTIONS,
  type ChapterResponse,
  type ChaptersResponse,
  type Genre,
  type Series,
  type SeriesDetails,
} from "./models";

export function parseSeriesList(series: Series[]): Highlight[] {
  return series
    .filter(({ type, redirectUrl }) => type !== "NOVEL" && !redirectUrl)
    .map(parseSeries);
}

export function parseSeries({ slug, title, cover, type, status }: Series): Highlight {
  return {
    id: slug,
    title: title.trim(),
    subtitle: [
      TYPE_OPTIONS.find(({ id }) => id === type)?.title,
      STATUS_OPTIONS.find(({ id }) => id === status)?.title,
    ]
      .filter((label) => label !== undefined)
      .join(" • "),
    cover: cover ?? "",
    contentRating: ContentRating.SUGGESTIVE,
    webUrl: `${DOMAIN}/series/${encodeURIComponent(slug)}`,
  };
}

export function parseGenres(genres: Genre[]): Option[] {
  return genres.map(({ slug, name }) => ({ id: slug, title: name.trim() }));
}

export function parseContent(series: SeriesDetails, genres: Genre[]): Content {
  const $ = cheerio.load(series.description ?? "");
  $("br").replaceWith("\n");
  $("p").append("\n\n");

  const staffItems = [
    { id: "author", name: series.author, role: "Author" },
    { id: "artist", name: series.artist, role: "Artist" },
  ].flatMap(({ id, name, role }) => (name ? staff.item({ id, title: name, subtitle: role }) : []));

  return {
    title: series.title.trim(),
    additionalTitles: (series.alternativeTitles ?? "")
      .split(",")
      .map((title) => title.trim())
      .filter((title) => title !== ""),
    cover: series.cover ?? "",
    summary: $("body").text().trim(),
    contentRating: ContentRating.SUGGESTIVE,
    contentType: parseContentType(series.type),
    status: parseStatus(series.status),
    recommendedPanelMode: series.type === "MANGA" ? ReadingMode.PAGED_MANGA : ReadingMode.WEBTOON,
    // The details don't have the slug that the search needs
    tags: parseGenres(genres.filter(({ id }) => series.genres?.some((genre) => genre.id === id))),
    additionalInfo:
      staffItems.length > 0
        ? [staff.section({ id: "creators", title: "Staff", hasMore: false, items: staffItems })]
        : [],
    webUrl: `${DOMAIN}/series/${encodeURIComponent(series.slug)}`,
  };
}

export function parseChapters({ data }: ChaptersResponse): Omit<Chapter, "index">[] {
  return data
    .filter((chapter) => chapter.isFree)
    .map((chapter) => ({
      chapterId: chapter.slug,
      number: chapter.number,
      volume: 0,
      title: chapter.title?.trim() || undefined,
      language: "en_US",
      date: new Date(chapter.createdAt),
    }));
}

export function parseChapterPages({ images }: ChapterResponse): ChapterPage[] {
  if (images.length === 0) throw new Error("No pages found in the chapter");

  return images.toSorted((a, b) => a.order - b.order).map(({ url }) => ({ url }));
}

function parseContentType(type: string): ContentType {
  switch (type) {
    case "MANGA":
      return ContentType.MANGA;
    case "MANHUA":
      return ContentType.MANHUA;
    case "MANHWA":
      return ContentType.MANHWA;
    default:
      return ContentType.COMIC;
  }
}

function parseStatus(status: string): PublicationStatus {
  switch (status) {
    case "COMPLETED":
      return PublicationStatus.COMPLETED;
    case "HIATUS":
      return PublicationStatus.HIATUS;
    case "DROPPED":
      return PublicationStatus.CANCELLED;
    default:
      return PublicationStatus.ONGOING;
  }
}
