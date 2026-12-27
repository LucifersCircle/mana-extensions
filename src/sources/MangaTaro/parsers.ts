/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Inkdex; Copyright © 2026 Lucifers Circle */

import {
  ContentRating,
  ContentType,
  PublicationStatus,
  ReadingMode,
  staff,
  tags,
  type AdditionalInfoSection,
  type Chapter,
  type ChapterPage,
  type Content,
  type Highlight,
  type Option,
} from "@mana-app/types";
import * as cheerio from "cheerio";

import {
  DOMAIN,
  LANGUAGES,
  TIME_UNITS,
  type ChapterContentResponse,
  type ChaptersResponse,
  type ComicSeries,
  type FeedManga,
  type FeedResponse,
  type FilterOptions,
  type SearchItem,
} from "./models";

export function parseHomepage(body: string): {
  featured: Highlight[];
  recent: Highlight[];
  popular: Highlight[];
  highscore: Highlight[];
  completed: Highlight[];
} {
  const $ = cheerio.load(body);

  const parseCards = (selector: string): Highlight[] =>
    $(selector)
      .toArray()
      .flatMap((element) => {
        const card = $(element);
        const labels = card
          .find("span")
          .toArray()
          .map((span) => $(span).text().trim());
        if (labels.includes("Novel")) return [];

        const links = card.find('a[href*="/manga/"]').addBack('a[href*="/manga/"]');
        const title = card.find("h2, h3").text().trim() || links.last().text().trim();

        return createHighlight(
          links.attr("href"),
          title,
          card.find("img").attr("src"),
          parseContentRating(labels),
        );
      });
  const parseSlider = (selector: string): Highlight[] =>
    parseFeed({ manga: JSON.parse($(selector).attr("data-initial") ?? "[]") as FeedManga[] });

  const sections = {
    featured: parseCards("#featured-carousel .carousel-slide"),
    recent: parseCards("#manga-grid > .group"),
    popular: parseSlider("#unified-manga-slider"),
    highscore: parseSlider("#highscore-manga-slider"),
    completed: parseCards("#sidebar-completed > a"),
  };
  if (Object.values(sections).every((items) => items.length === 0)) {
    throw new Error("No titles found on the homepage");
  }

  return sections;
}

export function parseFeed({ manga = [], chapters = [] }: FeedResponse): Highlight[] {
  const items = [
    ...manga
      .filter((item) => item.manga_type !== "Novel")
      .map((item) => createHighlight(item.permalink, item.title, item.cover)),
    ...chapters
      .filter((item) => item.manga_type !== "Novel")
      .map((item) => ({
        ...createHighlight(item.manga_url, item.manga_title, item.cover),
        subtitle: `Chapter ${item.chapter_number}`,
      })),
  ];

  // Several chapters of the same title can be popular
  return items.filter(({ id }, index) => items.findIndex((item) => item.id === id) === index);
}

export function parseSearchResults(items: SearchItem[]): Highlight[] {
  return items
    .filter(({ type }) => type !== "Novel")
    .map(({ url, title, cover }) => createHighlight(url, title, cover));
}

export function parseFilterOptions(body: string): FilterOptions {
  const $ = cheerio.load(body);

  // Only the genres have an ID that differs from their title
  const parseOptions = (selector: string): Option[] =>
    $(selector)
      .toArray()
      .map((element) => {
        const id = $(element).attr("data-value") ?? "";

        return { id, title: $(element).children("div").text().trim() || id };
      })
      .filter(({ id }) => id !== "" && id !== "Novel");

  const options = {
    genres: parseOptions(".genre-btn"),
    types: parseOptions(".type-btn"),
    statuses: parseOptions(".status-btn"),
    years: parseOptions(".year-btn"),
  };
  if (options.genres.length === 0) throw new Error("No genres found on the browse page");

  return options;
}

export function parseContent(body: string, genres: Option[]): Content {
  const $ = cheerio.load(body);

  const heading = $("h1").last();
  const title = heading.text().trim();
  if (!title) throw new Error("No title found on the details page");

  const series = $('script[type="application/ld+json"]')
    .toArray()
    .map((element) => JSON.parse($(element).text()) as ComicSeries)
    .find((data) => data["@type"] === "ComicSeries");
  if (!series) throw new Error("No series data found on the details page");

  const details = heading.parent();
  const labels = details
    .find('a[href*="/tag/"]')
    .toArray()
    .map((element) => $(element).text().trim());
  const year = details
    .find("span")
    .toArray()
    .map((element) => $(element).text().trim())
    .find((text) => /^\d{4}$/.test(text));
  const score = details.find(".rating-badge span").first().text().trim();
  const malId = $(".mal-info-section").attr("data-mal-id");

  const additionalInfo: AdditionalInfoSection[] = [];
  const author = decodeText(series.author?.name ?? "");
  if (author) {
    additionalInfo.push(
      staff.section({
        id: "creators",
        title: "Author & Artist",
        hasMore: false,
        items: [staff.item({ id: "author-artist", title: author })],
      }),
    );
  }
  const metadata = [
    ...(year ? [{ id: "year", title: `Original year: ${year}` }] : []),
    ...(score ? [{ id: "score", title: `User score: ${score}` }] : []),
  ];
  if (metadata.length > 0) {
    additionalInfo.push(
      tags.section({
        id: "source-metadata",
        title: "Metadata",
        items: metadata.map((item) => tags.item({ ...item, isNonInteractive: true })),
      }),
    );
  }

  const description = $("#description-content-tab");
  description.find("br").replaceWith("\n");
  description.find("p").append("\n\n");

  return {
    title,
    additionalTitles: heading
      .next("p")
      .text()
      .split(" / ")
      .map((alternativeTitle) => alternativeTitle.trim())
      .filter((alternativeTitle) => alternativeTitle !== ""),
    cover: parseCover(series.image),
    summary: description.text().trim(),
    contentRating: parseContentRating(labels),
    contentType: parseContentType(series.genre),
    status: parseStatus(series.status),
    recommendedPanelMode:
      series.genre === "Manhwa" || series.genre === "Manhua" || series.genre === "Webtoon"
        ? ReadingMode.WEBTOON
        : ReadingMode.PAGED_MANGA,
    // The details page only has the names of the genres, and not the IDs to search with
    tags: labels.map(
      (label) =>
        genres.find((genre) => genre.title.toLowerCase() === label.toLowerCase()) ?? {
          id: label,
          title: label,
          isNonInteractive: true,
        },
    ),
    additionalInfo,
    trackerInfo: malId ? { mal: malId } : undefined,
    webUrl: $('link[rel="canonical"]').attr("href"),
  };
}

export function parseMangaId(body: string): string {
  const mangaId = cheerio.load(body)("body").attr("data-manga-id");
  if (!mangaId) throw new Error("No manga ID found on the details page");

  return mangaId;
}

export function parseChapters({ chapters, message }: ChaptersResponse): Omit<Chapter, "index">[] {
  if (!chapters) throw new Error(`Failed to load the chapters: ${message}`);

  return chapters
    .filter((chapter) => chapter.chapter_type === "media")
    .map((chapter) => {
      const number = Number(chapter.chapter);
      const title = decodeText(chapter.title ?? "")
        .replace(/^(?:chapter|ch\.?)\s*\d+(?:\.\d+)?\s*[:–—-]?/i, "")
        .trim();

      return {
        chapterId: chapter.id,
        number: Number.isNaN(number) ? 0 : number,
        volume: 0,
        title:
          [Number.isNaN(number) ? chapter.chapter : "", title === "N/A" ? "" : title]
            .filter((part) => part !== "")
            .join(" — ") || undefined,
        language: LANGUAGES[chapter.language] ?? chapter.language,
        date: parseDate(chapter.date),
        webUrl: chapter.url,
        provider: chapter.group_name
          ? {
              id: chapter.group_id ?? chapter.group_name,
              name: decodeText(chapter.group_name),
            }
          : undefined,
      };
    });
}

export function parseChapterPages({ images, message }: ChapterContentResponse): ChapterPage[] {
  if (!images?.length) throw new Error(`No pages found for the chapter: ${message ?? "no images"}`);

  return images.map((url) => ({ url }));
}

function createHighlight(
  url: string | undefined,
  title: string,
  cover: string | null | undefined,
  contentRating = ContentRating.SUGGESTIVE,
): Highlight {
  const id = url?.match(/\/manga\/([^/?#]+)/)?.[1];
  if (!id || !title) throw new Error("Title without an ID or name in the list");

  return {
    id,
    title: decodeText(title),
    cover: parseCover(cover),
    contentRating,
    webUrl: `${DOMAIN}/manga/${id}`,
  };
}

// The API returns text with HTML entities
function decodeText(text: string): string {
  return cheerio.load(text)("body").text().trim();
}

// Titles without a cover have a placeholder from a website that no longer exists
function parseCover(url: string | null | undefined): string {
  return !url || url.startsWith("https://via.placeholder.com/") ? "" : url;
}

function parseContentRating(labels: string[]): ContentRating {
  const names = labels.map((label) => label.toLowerCase());
  if (names.some((name) => ["adult", "hentai", "smut", "erotica", "18+", "19+"].includes(name))) {
    return ContentRating.EXPLICIT;
  }

  return names.includes("mature") ? ContentRating.MATURE : ContentRating.SUGGESTIVE;
}

function parseContentType(type: string | undefined): ContentType | undefined {
  switch (type) {
    case "Manga":
    case "One-shot":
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
    case "Ongoing":
      return PublicationStatus.ONGOING;
    case "Completed":
      return PublicationStatus.COMPLETED;
    default:
      return undefined;
  }
}

// The API only returns how long ago a chapter was added
function parseDate(text: string): Date {
  const [, amount, unit = ""] = text.match(/^(\d+) (sec|min|hour|day|week|month|year)/) ?? [];

  return new Date(amount ? Date.now() - Number(amount) * (TIME_UNITS[unit] ?? 0) : 0);
}
