/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */
/* Copyright © 2026 Inkdex. Adapted from madara-extensions, see THIRD_PARTY_NOTICES.md */

import {
  Cipher,
  ContentRating,
  ContentType,
  Crypto,
  Key,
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
import { type AnyNode } from "domhandler";

import { type EncryptedPages } from "./models";

export function parseTitles(body: string): { items: Highlight[]; hasNextPage: boolean } {
  const $ = cheerio.load(body);

  // The tag pages and the search results use different cards
  const items = $(".page-item-detail, .c-tabs-item__content")
    .toArray()
    .map((element) => {
      const item = $(element);
      const link = item.find(".post-title a").first();
      const webUrl = link.attr("href");
      const id = webUrl?.match(/\/project\/([^/]+)/)?.[1];
      const title = link.text().trim();
      if (!id || !title) throw new Error("Title without an ID or name in the list");

      return {
        id,
        title,
        subtitle: item.find(".chapter").first().text().trim() || undefined,
        cover: parseCover(item.find("img").attr("src")),
        contentRating: parseContentRating(item),
        webUrl,
      };
    });

  return { items, hasNextPage: $(".navigation-ajax").length > 0 };
}

export function parseGenres(body: string): Option[] {
  const $ = cheerio.load(body);

  const genres = $('input[name="genre[]"]')
    .toArray()
    .map((element) => ({
      id: $(element).attr("value") ?? "",
      title: $(element).siblings("label").text().trim(),
    }));
  if (genres.length === 0) throw new Error("No genres found on the search page");

  return genres;
}

export function parseContent(body: string): Content {
  const $ = cheerio.load(body);

  const title = $(".post-title h1").first().text().trim();
  if (!title) throw new Error("No title found on the details page");

  const getField = (name: string): cheerio.Cheerio<AnyNode> =>
    $(".post-content_item")
      .filter((_, element) => $(element).find(".summary-heading").text().trim().startsWith(name))
      .first()
      .find(".summary-content");

  // Finished titles have a suffix, such as "Manhwa (Oneshot)"
  const contentType = parseContentType(getField("Type").text().trim().split(" ")[0] ?? "");
  if (contentType === ContentType.NOVEL) throw new Error("Novels are not supported");

  const staffItems = ["Author", "Artist"].flatMap((role) =>
    getField(role)
      .find("a")
      .toArray()
      .map((element) => $(element).text().trim())
      .map((name) =>
        staff.item({ id: `${role.toLowerCase()}:${name}`, title: name, subtitle: role }),
      ),
  );

  return {
    title,
    additionalTitles: getField("Alternative")
      .text()
      .split(",")
      .map((alternative) => alternative.trim())
      .filter((alternative) => alternative !== ""),
    cover: parseCover($(".summary_image img").attr("src")),
    summary: $(".summary__content p")
      .toArray()
      .map((element) => $(element).text().trim())
      .filter((paragraph) => paragraph !== "")
      .join("\n\n"),
    contentRating: parseContentRating($(".profile-manga")),
    contentType,
    status: parseStatus(getField("Status").text().trim()),
    recommendedPanelMode:
      contentType === ContentType.MANGA ? ReadingMode.PAGED_MANGA : ReadingMode.WEBTOON,
    tags: $(".genres-content a")
      .toArray()
      .map((element) => ({
        id:
          $(element)
            .attr("href")
            ?.match(/\/genre\/([^/]+)/)?.[1] ?? "",
        title: $(element).text().trim(),
      })),
    additionalInfo:
      staffItems.length > 0
        ? [staff.section({ id: "staff", title: "Staff", hasMore: false, items: staffItems })]
        : [],
    webUrl: $('link[rel="canonical"]').attr("href"),
    chapters: parseChapters(body),
  };
}

export function parseChapters(body: string): Chapter[] {
  const $ = cheerio.load(body);

  return $(".wp-manga-chapter:not(.premium)")
    .toArray()
    .reverse()
    .map((element, index) => {
      const link = $(element).children("a").first();
      const webUrl = link.attr("href");
      const chapterId = webUrl?.match(/\/project\/[^/]+\/([^/]+)/)?.[1];
      if (!chapterId) throw new Error("Chapter without an ID on the details page");

      const title = link.text().trim();
      const number = title.match(/(?:chapter|story|epilogue|prologue|extra)\s*(\d+(?:\.\d+)?)/i);

      return {
        chapterId,
        number: Number(number?.[1] ?? 0),
        index,
        volume: 0,
        title: title.replace(/^chapter\s*\d+(?:\.\d+)?\s*[:–—-]?\s*/i, "") || undefined,
        language: "en_US",
        // The website doesn't show when a chapter was released
        date: new Date(0),
        webUrl,
      };
    });
}

export async function parseChapterPages(body: string): Promise<ChapterPage[]> {
  // The pages are encrypted by the WP Manga Chapter Protector plugin, with the nonce as password
  const data = body.match(/var chapter_data\s*=\s*'([^']+)'/)?.[1];
  const nonce = body.match(/var wpmangaprotectornonce\s*=\s*'([^']+)'/)?.[1];
  if (!data || !nonce) {
    // Nothing in the chapter list shows which chapters are locked
    throw new Error(
      "No pages found on the chapter page, it may only be available after logging in",
    );
  }

  const { ct, s } = JSON.parse(data) as EncryptedPages;
  const ciphertext = Uint8Array.from(atob(ct), (char) => char.charCodeAt(0));
  const salt = Uint8Array.from(s.match(/../g) ?? [], (byte) => parseInt(byte, 16));
  const cipher = Cipher.aesCbc(await Key.fromPassphrase(nonce, salt));
  const decrypted = await Crypto.decrypt(cipher, ciphertext);

  // The list is encoded as JSON twice, which leaves only ASCII characters
  const json = JSON.parse(String.fromCharCode(...decrypted)) as string;
  return (JSON.parse(json) as string[]).map((url) => ({ url }));
}

function parseContentRating(element: cheerio.Cheerio<AnyNode>): ContentRating {
  // Titles with smut have an "18+" badge, and the tag pages don't list the genres
  if (element.find('.manga-title-badges.adult, a[href*="/genre/smut/"]').length > 0) {
    return ContentRating.EXPLICIT;
  }
  if (element.find('a[href*="/genre/adult/"], a[href*="/genre/mature/"]').length > 0) {
    return ContentRating.MATURE;
  }

  return ContentRating.SUGGESTIVE;
}

function parseContentType(type: string): ContentType {
  switch (type) {
    case "Manga":
      return ContentType.MANGA;
    case "Manhua":
      return ContentType.MANHUA;
    case "Manhwa":
      return ContentType.MANHWA;
    case "Novel":
      return ContentType.NOVEL;
    default:
      return ContentType.COMIC;
  }
}

function parseStatus(status: string): PublicationStatus | undefined {
  switch (status) {
    case "OnGoing":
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

// Removes the size from the file name to get the full cover
function parseCover(url: string | undefined): string {
  return url?.replace(/-\d+x\d+(?=\.\w+$)/, "") ?? "";
}
