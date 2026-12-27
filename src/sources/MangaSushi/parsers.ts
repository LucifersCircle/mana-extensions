/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */

import {
  ContentRating,
  ContentType,
  PublicationStatus,
  ReadingMode,
  staff,
  tags,
  type ChapterPage,
  type Content,
  type Option,
} from "@mana-app/types";
import * as cheerio from "cheerio";

import { DOMAIN, type ParsedChapter, type ParsedSearchResults } from "./models";

export function parseSearchResults(body: string): ParsedSearchResults {
  const $ = cheerio.load(body);

  if ($(".no-results").length > 0) return { items: [], total: 0 };

  const total = Number(
    $("h1.h4")
      .text()
      .match(/(\d+) results? for/)?.[1],
  );
  if (!total) throw new Error("No result count found on the search page");

  // The website ignores selected genres that have no titles, and shows other titles instead
  const selectedGenres = $('input[name="genre[]"]:checked')
    .toArray()
    .map((element) => $(element).attr("value"));
  const matchAll = $('select[name="op"]').val() === "1";
  const hasMatches = $(".c-tabs-item__content")
    .toArray()
    .some((element) => {
      const genres = parseGenreLinks($, $(".mg_genres a", element)).map((genre) => genre.id);
      return matchAll
        ? selectedGenres.every((genre) => genres.includes(genre ?? ""))
        : selectedGenres.some((genre) => genres.includes(genre ?? ""));
    });
  if (selectedGenres.length > 0 && !hasMatches) return { items: [], total: 0 };

  // Announcements are listed as titles, but don't have a latest chapter
  const items = $(".c-tabs-item__content:has(.latest-chap)")
    .toArray()
    .map((element) => {
      const link = $(".post-title a", element);
      const id = link.attr("href")?.match(/\/manga\/([^/]+)/)?.[1];
      const title = link.text().trim();
      if (!id || !title) throw new Error("Title without an ID or name in the list");

      return {
        id,
        title,
        subtitle: $(".latest-chap .chapter a", element).text().trim() || undefined,
        cover: parseCover($("img", element)),
        contentRating: parseContentRating(parseGenreLinks($, $(".mg_genres a", element))),
        webUrl: `${DOMAIN}/manga/${id}/`,
      };
    });

  return { items, total };
}

export function parseGenres(body: string): Option[] {
  const $ = cheerio.load(body);

  const genres = $('input[name="genre[]"]')
    .toArray()
    .map((element) => ({
      id: $(element).attr("value") ?? "",
      title: $(element).next("label").text().trim(),
    }));
  if (genres.length === 0) throw new Error("No genres found on the search page");

  return genres;
}

export function parseContent(body: string): Content {
  const $ = cheerio.load(body);

  const title = $(".post-title h1").text().trim();
  if (!title) throw new Error("No title found on the details page");

  const fields = Object.fromEntries(
    $(".post-content_item")
      .toArray()
      .map((element) => [
        $(".summary-heading", element).text().trim(),
        $(".summary-content", element).text().trim(),
      ]),
  );
  const genres = parseGenreLinks($, $(".genres-content a"));
  const staffItems = [
    { selector: ".author-content a", role: "Author" },
    { selector: ".artist-content a", role: "Artist" },
  ].flatMap(({ selector, role }) =>
    $(selector)
      .toArray()
      .map((element) => {
        const name = $(element).text().trim();
        return staff.item({ id: `${role.toLowerCase()}:${name}`, title: name, subtitle: role });
      }),
  );
  const score = $('[property="ratingValue"]').text().trim();
  const votes = Number($('[property="ratingCount"]').text());
  const publicationItems = [
    ...(fields["Release"] ? [{ id: "release", title: `Release: ${fields["Release"]}` }] : []),
    ...(votes
      ? [{ id: "score", title: `★ ${score}/5 (${votes} ${votes === 1 ? "vote" : "votes"})` }]
      : []),
  ].map((item) => tags.item({ ...item, isNonInteractive: true }));

  // Keep the line breaks, which are lost when only the text is read
  $(".summary__content br").replaceWith("\n");
  $(".summary__content p").append("\n");

  return {
    title,
    // Not split, because the titles are separated by commas but can also contain them
    additionalTitles: fields["Alternative"] ? [fields["Alternative"]] : [],
    cover: parseCover($(".summary_image img")),
    summary: $(".summary__content").text().trim(),
    contentRating: parseContentRating(genres),
    contentType: parseContentType(fields["Type"]),
    status: parseStatus(fields["Status"]),
    recommendedPanelMode: ReadingMode.PAGED_MANGA,
    tags: genres,
    additionalInfo: [
      ...(staffItems.length > 0
        ? [staff.section({ id: "staff", title: "Staff", hasMore: false, items: staffItems })]
        : []),
      ...(publicationItems.length > 0
        ? [tags.section({ id: "publication", title: "Publication", items: publicationItems })]
        : []),
    ],
    webUrl: $(".summary_image a").attr("href"),
  };
}

export function parseChapters(body: string): ParsedChapter[] {
  const $ = cheerio.load(body);

  if ($(".listing-chapters_wrap").length === 0) throw new Error("No chapter list found");

  // The website lists the newest chapter first
  return $("li.wp-manga-chapter")
    .toArray()
    .reverse()
    .map((element) => {
      const link = $("a", element).first();
      const webUrl = link.attr("href");
      const chapterId = webUrl?.match(/\/manga\/[^/]+\/([^/]+)/)?.[1];
      const label = link.text().trim();
      if (!chapterId || !label)
        throw new Error("Chapter without an ID or name in the chapter list");

      // Such as "Chapter 12.5" and "Chapter 45 - END"
      const [, number, title] = label.match(/^chapter\s*(\d+(?:\.\d+)?)[\s:–-]*(.*)$/i) ?? [];

      return {
        chapterId,
        number: Number(number ?? 0),
        volume: 0,
        title: (number ? title : label) || undefined,
        language: "en_US",
        date: parseDate($(".chapter-release-date", element).text().trim()),
        webUrl,
      };
    });
}

export function parseChapterPages(body: string): ChapterPage[] {
  const $ = cheerio.load(body);

  const pages = $(".reading-content img.wp-manga-chapter-img")
    .toArray()
    .map((element) => {
      const url = $(element).attr("data-src")?.trim();
      if (!url) throw new Error("Page without an image on the chapter page");

      return { url };
    });
  if (pages.length === 0) throw new Error("No pages found on the chapter page");

  return pages;
}

function parseGenreLinks($: cheerio.CheerioAPI, links: ReturnType<cheerio.CheerioAPI>): Option[] {
  return links.toArray().map((element) => {
    const title = $(element).text().trim();
    const id = $(element)
      .attr("href")
      ?.match(/\/manga-genre\/([^/]+)/)?.[1];
    if (!id) throw new Error(`No ID found for the genre ${title}`);

    return { id, title };
  });
}

// The website only links to thumbnails, which have their size added to the name of the full cover
function parseCover(image: ReturnType<cheerio.CheerioAPI>): string {
  return image.attr("data-src")?.replace(/-\d+x\d+(?=\.\w+$)/, "") ?? "";
}

function parseContentRating(genres: Option[]): ContentRating {
  const ids = genres.map((genre) => genre.id);
  if (ids.includes("adult") || ids.includes("smut")) return ContentRating.EXPLICIT;
  if (ids.includes("mature") || ids.includes("ecchi")) return ContentRating.MATURE;

  return ContentRating.SUGGESTIVE;
}

function parseContentType(type: string | undefined): ContentType | undefined {
  switch (type) {
    case "Manga":
      return ContentType.MANGA;
    case "Manhua":
      return ContentType.MANHUA;
    case "Manhwa":
      return ContentType.MANHWA;
    default:
      return undefined;
  }
}

function parseStatus(status: string | undefined): PublicationStatus | undefined {
  switch (status) {
    case "OnGoing":
      return PublicationStatus.ONGOING;
    case "Completed":
      return PublicationStatus.COMPLETED;
    case "Canceled":
      return PublicationStatus.CANCELLED;
    case "On Hold":
      return PublicationStatus.HIATUS;
    default:
      return undefined;
  }
}

// New chapters have a relative date, such as "2 days ago", and others an absolute one
function parseDate(text: string): Date {
  const [, amount, unit] = text.match(/^(\d+) (sec|min|hour|day|week|month|year)\w* ago$/) ?? [];
  if (!amount || !unit) return new Date(text);

  const seconds = {
    sec: 1,
    min: 60,
    hour: 3600,
    day: 86400,
    week: 604800,
    month: 2592000,
    year: 31536000,
  }[unit];
  return new Date(Date.now() - Number(amount) * (seconds ?? 0) * 1000);
}
