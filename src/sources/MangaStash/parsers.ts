/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */

import {
  ContentRating,
  ContentType,
  PublicationStatus,
  ReadingMode,
  staff,
  tags,
  type Chapter,
  type ChapterPage,
  type Content,
  type Highlight,
} from "@mana-app/types";
import * as cheerio from "cheerio";

import { DOMAIN, FILTERS } from "./models";

export function parseHome(body: string): { popular: Highlight[]; latest: Highlight[] } {
  const $ = cheerio.load(body);

  const popular = parseTitles($, ".home-popular a.series-card");
  const latest = parseTitles($, ".latest-updates > .update-row");
  if (popular.length === 0) throw new Error("No popular titles found on the home page");
  if (latest.length === 0) throw new Error("No latest updates found on the home page");

  return { popular, latest };
}

// The browse and search pages use different rows, but share the same pagination
export function parseTitleList(body: string): { items: Highlight[]; hasNextPage: boolean } {
  const $ = cheerio.load(body);

  if ($(".browse-results, .search-page").length === 0) {
    throw new Error("No title list found on the page");
  }

  return {
    items: parseTitles($, ".series-grid > a.series-card, .search-results > a.search-result-row"),
    hasNextPage: $(".pagination .page-next").length > 0,
  };
}

function parseTitles($: cheerio.CheerioAPI, selector: string): Highlight[] {
  return $(selector)
    .toArray()
    .map((element) => {
      const link = $(element).is("a") ? $(element) : $("a.update-title", element);
      const id = link.attr("href")?.match(/^\/([^/]+)\/$/)?.[1];
      const title = $("h3, a.update-title", element).text().trim();
      if (!id || !title) throw new Error("Title without an ID or name in the list");

      return {
        id,
        title,
        cover: parseCover($("img", element)),
        contentRating: parseContentRating(parseLabels($, ".badge", element)),
        webUrl: `${DOMAIN}/${id}/`,
      };
    });
}

export function parseContent(body: string): Content {
  const $ = cheerio.load(body);

  const title = $(".series-header h1").text().trim();
  if (!title) throw new Error("No title found on the details page");

  const romajiTitle = $(".series-title-romaji").text().trim();
  const author = $(".series-author")
    .text()
    .trim()
    .replace(/^by\s+/, "");
  const badges = parseLabels($, ".series-badges .badge");
  const tagGroups = $(".series-tags .tag-group")
    .toArray()
    .map((group) => {
      const groupTitle = $(".tag-category", group).text().trim().replace(/:$/, "");

      return {
        // The app searches for a tag with the filter that has the same ID
        id: FILTERS.find((filter) => filter.title === groupTitle)?.id ?? groupTitle.toLowerCase(),
        title: groupTitle,
        items: $("a.tag-chip", group)
          .toArray()
          .map((element) => {
            const tagTitle = $(element).text().trim();
            // Either "/browse/?genre=comedy" or "/genre/action/"
            const id = $(element)
              .attr("href")
              ?.match(/([^/=]+)\/?$/)?.[1];
            if (!id) throw new Error(`No ID found for the tag ${tagTitle}`);

            return { id, title: tagTitle };
          }),
      };
    });
  const formats = tagGroups.find(({ id }) => id === "format")?.items.map(({ id }) => id) ?? [];

  return {
    title,
    additionalTitles: romajiTitle ? [romajiTitle] : [],
    cover: parseCover($(".series-cover img")),
    summary: $(".series-description").text().trim(),
    contentRating: parseContentRating(badges),
    contentType: parseContentType(formats),
    status: parseStatus(badges),
    recommendedPanelMode: parseReadingMode(formats),
    tags: tagGroups.find(({ id }) => id === "genres")?.items ?? [],
    additionalInfo: [
      ...(author
        ? [
            staff.section({
              id: "staff",
              title: "Staff",
              hasMore: false,
              items: [staff.item({ id: author, title: author, subtitle: "Author" })],
            }),
          ]
        : []),
      ...tagGroups
        .filter(({ id }) => id !== "genres")
        .map(({ id, title: groupTitle, items }) =>
          tags.section({ id, title: groupTitle, items: items.map((item) => tags.item(item)) }),
        ),
    ],
    chapters: parseChapters($),
  };
}

function parseChapters($: cheerio.CheerioAPI): Chapter[] {
  const chapters = $("#chapter-list > a.chapter-row")
    .toArray()
    .map((element, index) => {
      const chapterId = $(element).attr("href")?.replace(/^\//, "");
      const number = Number($(element).attr("data-num") ?? NaN);
      if (!chapterId || Number.isNaN(number)) {
        throw new Error("Chapter without an ID or number on the details page");
      }

      return {
        chapterId,
        number,
        index,
        volume: 0,
        title: $(".chapter-title", element).text().trim() || undefined,
        language: "en_US",
        // The app requires a date, but the website doesn't show one in the list
        date: new Date(0),
        webUrl: `${DOMAIN}/${chapterId}`,
      };
    });
  if (chapters.length === 0) throw new Error("No chapters found on the details page");

  return chapters;
}

export function parseChapterPages(body: string): ChapterPage[] {
  const $ = cheerio.load(body);

  return $("#reader-pages .reader-page-inner > img")
    .toArray()
    .map((element) => {
      const path = $(element).attr("data-src") ?? $(element).attr("src");
      if (!path) throw new Error("Page without an image on the chapter page");

      return { url: path.startsWith("/") ? `${DOMAIN}${path}` : path };
    });
}

// The website doesn't update the thumbnail when a cover changes, so some still show a chapter page
function parseCover(image: ReturnType<cheerio.CheerioAPI>): string {
  return image.attr("src")?.replace("/covers/thumbnails/", "/covers/") ?? "";
}

function parseLabels(
  $: cheerio.CheerioAPI,
  selector: string,
  context?: Parameters<cheerio.CheerioAPI>[1],
): string[] {
  return $(selector, context)
    .toArray()
    .map((badge) => $(badge).text().trim());
}

// Only the search and details pages show the rating, as a badge next to the status
function parseContentRating(badges: string[]): ContentRating {
  if (badges.includes("Mature")) return ContentRating.MATURE;
  if (badges.includes("Safe")) return ContentRating.SAFE;

  return ContentRating.SUGGESTIVE;
}

function parseStatus(badges: string[]): PublicationStatus | undefined {
  if (badges.includes("Ongoing")) return PublicationStatus.ONGOING;
  if (badges.includes("Completed")) return PublicationStatus.COMPLETED;
  if (badges.includes("Hiatus")) return PublicationStatus.HIATUS;
  if (badges.includes("Cancelled")) return PublicationStatus.CANCELLED;

  return undefined;
}

function parseContentType(formats: string[]): ContentType | undefined {
  if (formats.includes("manga")) return ContentType.MANGA;
  if (formats.includes("manhwa")) return ContentType.MANHWA;
  if (formats.includes("manhua")) return ContentType.MANHUA;

  return undefined;
}

function parseReadingMode(formats: string[]): ReadingMode | undefined {
  if (formats.includes("webtoon")) return ReadingMode.WEBTOON;
  if (formats.includes("manga")) return ReadingMode.PAGED_MANGA;

  return undefined;
}
