/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */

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
  type ChaptersResponse,
  type CollectionsResponse,
  type Genre,
  type Post,
  type PostDetails,
} from "./models";

// The featured and popular today lists are only available on the homepage
export function parseHomepage(body: string): { featured: Highlight[]; popularToday: Highlight[] } {
  const $ = cheerio.load(body);

  // Not every link has a cover, so the titles are read from the page data instead
  const titles = new Map(
    Array.from(
      body.matchAll(
        /\{id:(\d+),slug:"([^"]+)",postTitle:("(?:[^"\\]|\\.)+")[^{}]*?featuredImage:"([^"]+)"/g,
      ),
      ([, id = "", slug = "", title = "", cover = ""]) => [
        slug,
        {
          id: createContentId(id, slug),
          title: JSON.parse(title) as string,
          cover: parseImageUrl(cover),
          contentRating: ContentRating.SUGGESTIVE,
        },
      ],
    ),
  );

  const parseLinks = (selector: string): Highlight[] =>
    $(`${selector} a[href^="/series/"]`)
      .toArray()
      .map((element) => {
        const slug = decodeURIComponent($(element).attr("href")?.split("/")[2] ?? "");
        const title = titles.get(slug);
        if (!title) throw new Error(`No data found for the title ${slug} on the homepage`);

        return title;
      });

  const featured = parseLinks("section.main-banner-slider");
  const popularToday = parseLinks('section:has(h2:contains("Popular Today"))');
  if (featured.length === 0 && popularToday.length === 0) {
    throw new Error("No titles found on the homepage");
  }

  return { featured, popularToday };
}

export function parsePosts(posts: Post[]): Highlight[] {
  return posts.filter((post) => !post.isNovel).map(parsePost);
}

export function parsePost(post: Post): Highlight {
  const chapterCount = post._count?.chapters;
  const latestChapter = post.chapters?.[0]?.number;

  let subtitle: string | undefined;
  if (chapterCount !== undefined) subtitle = `${chapterCount} Chapters`;
  else if (latestChapter !== undefined) subtitle = `Ch. ${latestChapter}`;

  return {
    id: createContentId(post.id, post.slug),
    title: post.postTitle,
    subtitle,
    cover: parseImageUrl(post.featuredImage),
    contentRating: parseContentRating(post),
    webUrl: `${DOMAIN}/series/${post.slug}`,
  };
}

export function parseCollections({ collections }: CollectionsResponse): Option[] {
  return collections.map(({ slug, title }) => ({ id: slug, title: title.trim() }));
}

export function parseGenres(genres: Genre[]): Option[] {
  return genres
    .filter(({ name }) => name !== "hidden")
    .map(({ id, name }) => ({ id: id.toString(), title: name.trim() }));
}

export function parseContent(post: PostDetails): Content {
  const alternativeTitles = post.alternativeTitles?.trim() ?? "";
  const summary = (post.postContent ?? "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|pre|div)>/gi, "$&\n\n");
  const staffItems = [
    { name: post.author, role: "Author" },
    { name: post.artist, role: "Artist" },
  ].flatMap(({ name, role }) =>
    name ? staff.item({ id: `${role.toLowerCase()}:${name}`, title: name, subtitle: role }) : [],
  );

  return {
    title: post.postTitle,
    // The separator differs per title, and commas can also be part of a title
    additionalTitles: alternativeTitles
      .split(/ [/•] |\n/.test(alternativeTitles) ? / [/•] |\n/ : ",")
      .map((title) => title.trim())
      .filter((title) => title !== ""),
    cover: parseImageUrl(post.featuredImage),
    summary: cheerio
      .load(summary)("body")
      .text()
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
    contentRating: parseContentRating(post),
    contentType: parseContentType(post.seriesType),
    status: parseStatus(post.seriesStatus),
    recommendedPanelMode: ReadingMode.WEBTOON,
    tags: parseGenres(post.genres),
    additionalInfo:
      staffItems.length > 0
        ? [staff.section({ id: "staff", title: "Staff", hasMore: false, items: staffItems })]
        : [],
    webUrl: `${DOMAIN}/series/${post.slug}`,
  };
}

export function parseChapters({ post }: ChaptersResponse): Omit<Chapter, "index">[] {
  return post.chapters
    .filter((chapter) => !chapter.isLocked)
    .map((chapter) => ({
      chapterId: chapter.id.toString(),
      number: chapter.number,
      volume: 0,
      // Some titles repeat the chapter number, which the app already shows
      title:
        chapter.title?.replace(/^\s*(?:chapter|ch\.?)\s*\d+(?:\.\d+)?\s*[:–—-]?/i, "").trim() ||
        undefined,
      language: "en_US",
      date: new Date(chapter.createdAt),
      webUrl: `${DOMAIN}/series/${chapter.mangaPost.slug}/${chapter.slug}`,
    }));
}

export function parseChapterPages(body: string): ChapterPage[] {
  const $ = cheerio.load(body);

  const pages = $(".comic-images-wrapper img")
    .toArray()
    .map((element) => {
      const url = $(element).attr("src");
      if (!url) throw new Error("Page without an image on the chapter page");

      return { url };
    });
  if (pages.length === 0) throw new Error("No pages found on the chapter page");

  return pages;
}

// Users have saved IDs in this format, so the encoding of the slug must not change
function createContentId(id: number | string, slug: string): string {
  const encodedSlug = encodeURIComponent(slug).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );

  return `${id}:${encodedSlug}`;
}

// Only the details have a rating, and not for every title
function parseContentRating(post: {
  contentRating?: string | null;
  genres: Genre[];
}): ContentRating {
  switch (post.contentRating) {
    case "erotica":
    case "pornographic":
      return ContentRating.EXPLICIT;
    case "suggestive":
      return ContentRating.SUGGESTIVE;
  }
  if (post.genres.some(({ name }) => name === "Mature")) return ContentRating.MATURE;

  return post.contentRating === "safe" ? ContentRating.SAFE : ContentRating.SUGGESTIVE;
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
    case "CANCELLED":
    case "DROPPED":
      return PublicationStatus.CANCELLED;
    case "HIATUS":
      return PublicationStatus.HIATUS;
    default:
      return PublicationStatus.ONGOING;
  }
}

// Older covers have spaces in their file name
function parseImageUrl(url: string | null): string {
  return url?.replaceAll(" ", "%20") ?? "";
}
