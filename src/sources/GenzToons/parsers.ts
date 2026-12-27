/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */
/* Copyright 2024 Paperback Community. Adapted from the MIT-licensed code by nicartjay and
 * keiyoushi, see THIRD_PARTY_NOTICES.md */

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

import { DOMAIN, type ChaptersResponse, type SearchResponse } from "./models";

export function parseSearchResults({ html }: SearchResponse): Highlight[] {
  const $ = cheerio.load(html);

  return $('a[data-type]:not([data-type="novel"])')
    .toArray()
    .map((element) => {
      const item = $(element);
      const id = item.attr("href")?.slice(1);
      const title = item.find("h2").text().trim();
      if (!id || !title) throw new Error("Title without an ID or name in the search results");

      // Only the first three genres are listed, so the rating can be higher on the details page
      const genres = item
        .find("span.rounded-full")
        .toArray()
        .map((genre) => $(genre).text());

      return {
        id,
        title,
        subtitle: item.attr("data-type")?.replace(/^\w/, (char) => char.toUpperCase()),
        cover: item.find("img").attr("data-src") ?? "",
        contentRating: parseContentRating(genres),
        webUrl: `${DOMAIN}/${id}`,
      };
    });
}

export function parseGenres(body: string): Option[] {
  const $ = cheerio.load(body);

  const genres = $("#fsel-genres .fsel-opt-label")
    .toArray()
    .map((element) => {
      const id = $(element).text().trim();
      return { id, title: id.replace(/\b\w/g, (char) => char.toUpperCase()) };
    });
  if (genres.length === 0) throw new Error("No genres found on the browse page");

  return genres;
}

export function parseContent(body: string): Content {
  const $ = cheerio.load(body);

  const title = $("h1").first().text().trim();
  // Pages that aren't a title have a heading as well
  if (!title || $("#chapters-list").length === 0) {
    throw new Error("No title found on the details page");
  }

  const getField = (name: string): string => {
    const label = $(".text-xs")
      .filter((_, element) => $(element).text().trim() === name)
      .first();
    const value = label.next().length > 0 ? label.next() : label.parent().next();

    return value.text().trim();
  };

  const tags = $('a[href*="tag%5B%5D="]')
    .toArray()
    .map((element) => $(element).text().trim())
    .map((genre) => ({ id: genre.toLowerCase(), title: genre }));
  const staffItems = ["Author", "Artist"].flatMap((role) => {
    const name = getField(role);
    return name && name !== "-"
      ? staff.item({ id: `${role}:${name}`, title: name, subtitle: role })
      : [];
  });
  const alternativeTitle = $("h1 + p").first().text().trim();
  const contentType = parseContentType(getField("Type"));

  return {
    title,
    additionalTitles: alternativeTitle ? [alternativeTitle] : [],
    cover: $("#cover-zoom-btn img").attr("data-src") ?? "",
    summary: $("#series-desc").text().trim(),
    contentRating: parseContentRating(tags.map((tag) => tag.title)),
    contentType,
    status: parseStatus(getField("Status")),
    recommendedPanelMode:
      contentType === ContentType.MANGA ? ReadingMode.PAGED_MANGA : ReadingMode.WEBTOON,
    tags,
    additionalInfo:
      staffItems.length > 0
        ? [staff.section({ id: "staff", title: "Staff", hasMore: false, items: staffItems })]
        : [],
    webUrl: $('link[rel="canonical"]').attr("href"),
  };
}

export function parseSeriesUid(body: string): string {
  const uid = cheerio.load(body)("#chapters-list").attr("data-series-uid");
  if (!uid) throw new Error("No series UID found on the details page");

  return uid;
}

export function parseChapters({ rows_html }: ChaptersResponse, seriesUid: string): Chapter[] {
  const $ = cheerio.load(rows_html);

  return (
    $('.chapter-row[data-ch-locked="0"]')
      .toArray()
      .map((element) => {
        const uid = $(element).attr("data-ch-uid");
        const label = $(element).attr("data-ch-label")?.trim() ?? "";
        const number = label.match(/\d+(?:\.\d+)?/)?.[0];
        if (!uid || !number) throw new Error(`Chapter "${label}" without a UID or number`);

        return {
          // Users have saved IDs in this format, and the website redirects it to the chapter
          chapterId: `chapter/${seriesUid}-${uid}`,
          number: Number(number),
          volume: 0,
          title: label.replace(/^\w+\s*\d+(?:\.\d+)?\s*[:–—-]?\s*/, "") || undefined,
          language: "en_US",
          date: new Date(Number($(element).attr("data-ch-date")) * 1000),
          webUrl: `${DOMAIN}${$(element).attr("data-ch-url")}`,
        };
      })
      // The website sorts by name, which puts chapters with a typo in the wrong place
      .sort((a, b) => a.number - b.number)
      .map((chapter, index) => ({ ...chapter, index }))
  );
}

export function parseChapterPages(body: string): ChapterPage[] {
  const $ = cheerio.load(body);

  const pages = $("img.reader-page")
    .toArray()
    .map((element) => {
      const url = $(element).attr("src");
      if (!url) throw new Error("Page without an image on the chapter page");

      return { url };
    });
  if (pages.length === 0) throw new Error("No pages found on the chapter page");

  return pages;
}

function parseContentRating(genres: string[]): ContentRating {
  if (genres.some((genre) => /^(?:smut|hentai|erotica)$/i.test(genre.trim()))) {
    return ContentRating.EXPLICIT;
  }
  if (genres.some((genre) => /^(?:adult|mature)$/i.test(genre.trim()))) return ContentRating.MATURE;

  return ContentRating.SUGGESTIVE;
}

function parseContentType(type: string): ContentType {
  switch (type) {
    case "MANGA":
      return ContentType.MANGA;
    case "MANHUA":
      return ContentType.MANHUA;
    case "MANHWA":
      return ContentType.MANHWA;
    case "NOVEL":
      return ContentType.NOVEL;
    default:
      return ContentType.COMIC;
  }
}

function parseStatus(status: string): PublicationStatus | undefined {
  switch (status) {
    case "Ongoing":
      return PublicationStatus.ONGOING;
    case "Completed":
      return PublicationStatus.COMPLETED;
    case "Dropped":
      return PublicationStatus.CANCELLED;
    case "Hiatus":
      return PublicationStatus.HIATUS;
    default:
      return undefined;
  }
}
