/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Inkdex; Copyright © 2026 Lucifers Circle */
/* Adapted from the VyManga extension by Popmango, see THIRD_PARTY_NOTICES.md */

import {
  ContentRating,
  PublicationStatus,
  staff,
  type Chapter,
  type ChapterPage,
  type Content,
  type Highlight,
  type Option,
} from "@mana-app/types";
import * as cheerio from "cheerio";

import { DOMAIN, TIME_UNITS } from "./models";

export function parseSearchResults(body: string): { items: Highlight[]; hasNextPage: boolean } {
  const $ = cheerio.load(body);

  const items = $(".comic-card")
    .toArray()
    .map((element) => {
      const card = $(element);
      const id = card
        .find("a")
        .attr("href")
        ?.match(/\/manga\/([^/?#]+)/)?.[1];
      const title = card.find("h3").text().trim();
      if (!id || !title) throw new Error("Title without an ID or name on the search page");

      return {
        id,
        title,
        subtitle: card.find("p").text().replace(/\s+/g, " ").trim() || undefined,
        cover: card.find("img").attr("src") ?? "",
        contentRating: ContentRating.SUGGESTIVE,
        webUrl: `${DOMAIN}/manga/${id}`,
      };
    });

  return { items, hasNextPage: $('[rel="next"]').length > 0 };
}

export function parseGenres(body: string): Option[] {
  const $ = cheerio.load(body);

  const genres = $(".checkbox-genre[data-value]")
    .toArray()
    .map((element) => ({
      id: $(element).attr("data-value") ?? "",
      title: $(element).text().trim(),
    }));
  if (genres.length === 0) throw new Error("No genres found on the search page");

  return genres;
}

export function parseContent(body: string, genres: Option[]): Content {
  const $ = cheerio.load(body);

  const title = $("h1").text().trim();
  if (!title) throw new Error("No title found on the details page");

  const parseLinks = (label: string): string[] => [
    ...new Set(
      $(`dt:contains("${label}") + dd a`)
        .toArray()
        .map((element) => $(element).text().trim()),
    ),
  ];
  const labels = parseLinks("Genres");
  const staffItems = ["Author", "Artist"].flatMap((role) =>
    parseLinks(role).map((name) =>
      staff.item({ id: `${role.toLowerCase()}:${name}`, title: name, subtitle: role }),
    ),
  );

  const summary = $(".summary .content");
  summary.find("br").replaceWith("\n");

  return {
    title,
    additionalTitles: $("h1 + p")
      .text()
      .split(" , ")
      .map((alternativeTitle) => alternativeTitle.trim())
      .filter((alternativeTitle) => alternativeTitle !== ""),
    cover: $("img.manga-cover-main").attr("src") ?? "",
    summary: summary.text().trim(),
    contentRating: parseContentRating(labels),
    status: parseStatus($('.v2-hero-head span[class*="rounded-full"]').text().trim()),
    // The details page only has the names of the genres, and not the IDs to search with
    tags: labels.map(
      (label) =>
        genres.find((genre) => genre.title.toLowerCase() === label.toLowerCase()) ?? {
          id: label,
          title: label,
          isNonInteractive: true,
        },
    ),
    additionalInfo:
      staffItems.length > 0
        ? [staff.section({ id: "creators", title: "Creators", hasMore: false, items: staffItems })]
        : [],
    chapters: parseChapters(body),
    webUrl: $('link[rel="canonical"]').attr("href"),
  };
}

export function parseChapters(body: string): Chapter[] {
  const $ = cheerio.load(body);
  const occurrences = new Map<string, number>();

  return $("a.list-chapter")
    .toArray()
    .reverse()
    .map((element, index) => {
      const webUrl = $(element).attr("href");
      const name = $(element).find(".v2-ch-name").text().trim();
      if (!webUrl || !name) throw new Error("Chapter without a link or name on the details page");

      // Bonus chapters have "chapter-false" instead of a number
      const number = $(element)
        .attr("id")
        ?.match(/^chapter-(\d+(?:\.\d+)?)$/)?.[1];

      // The link changes on every visit, and some numbers are used by several chapters
      const id = number ? `chapter-${number}` : name;
      const occurrence = (occurrences.get(id) ?? 0) + 1;
      occurrences.set(id, occurrence);

      return {
        chapterId: occurrence > 1 ? `${id}:${occurrence}` : id,
        number: Number(number ?? 0),
        index,
        volume: 0,
        title: name.replace(/^chapter\s*\d+(?:\.\d+)?\s*:?/i, "").trim() || undefined,
        language: "en_US",
        date: parseDate($(element).find(".v2-ch-date").text().trim()),
        webUrl,
      };
    });
}

export function parseChapterPages(body: string): ChapterPage[] {
  const $ = cheerio.load(body);

  const pages = $(".carousel-item[data-page] img")
    .toArray()
    .map((element) => {
      const url = $(element).attr("data-src") ?? $(element).attr("src");
      if (!url) throw new Error("Page without an image on the chapter page");

      return { url };
    });
  if (pages.length === 0) throw new Error("No pages found on the chapter page");

  return pages;
}

function parseContentRating(labels: string[]): ContentRating {
  if (labels.some((label) => ["Smut", "Hentai", "Erotica"].includes(label))) {
    return ContentRating.EXPLICIT;
  }

  return labels.some((label) => ["Adult", "Mature"].includes(label))
    ? ContentRating.MATURE
    : ContentRating.SUGGESTIVE;
}

function parseStatus(status: string): PublicationStatus | undefined {
  switch (status) {
    case "Ongoing":
      return PublicationStatus.ONGOING;
    case "Completed":
      return PublicationStatus.COMPLETED;
    default:
      return undefined;
  }
}

// Recent chapters only have a relative date, such as "9 minutes ago"
function parseDate(text: string): Date {
  const [, amount, unit = ""] =
    text.match(/^(\d+) (second|minute|hour|day|week|month|year)s? ago$/) ?? [];

  return new Date(
    amount ? Date.now() - Number(amount) * (TIME_UNITS[unit] ?? 0) : Date.parse(`${text} UTC`) || 0,
  );
}
