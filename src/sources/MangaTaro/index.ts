/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Inkdex; Copyright © 2026 Lucifers Circle */

import {
  Body,
  CatalogRating,
  HttpStatusError,
  SearchListSection,
  SearchMenuPicker,
  SearchMultiPickerSheet,
  SearchSortSection,
  SectionStyle,
  type Chapter,
  type ChapterData,
  type Content,
  type ContentSource,
  type CoverRequestHandler,
  type DeepLinkContext,
  type HttpClient,
  type Option,
  type PagedSearchResult,
  type PageLink,
  type PageLinkResolver,
  type PageRequestHandler,
  type PageSection,
  type ResolvedPageSection,
  type SearchForm,
  type SearchRequest,
  type SortOption,
  type SourceConfig,
  type SourceInfo,
} from "@mana-app/types";

import { filterByRating } from "../../shared/ratings";
import {
  CHAPTERS_PAGE_SIZE,
  DOMAIN,
  FEEDS,
  GENRE_MATCH_OPTIONS,
  SORT_OPTIONS,
  type ChapterContentResponse,
  type ChaptersResponse,
  type FeedResponse,
  type Filters,
  type SearchItem,
} from "./models";
import { client, createChaptersToken, imageClient } from "./network";
import {
  parseChapterPages,
  parseChapters,
  parseContent,
  parseFeed,
  parseFilterOptions,
  parseHomepage,
  parseMangaId,
  parseSearchResults,
} from "./parsers";

export class Target
  implements ContentSource, PageLinkResolver, CoverRequestHandler, PageRequestHandler
{
  readonly info: SourceInfo = {
    id: "MangaTaro",
    name: "MangaTaro",
    version: "0.0.1-alpha.5",
    description: "Extension that pulls content from mangataro.org.",
    thumbnail: "MangaTaro.png",
    website: DOMAIN,
    rating: CatalogRating.MIXED,
    supportedLanguages: ["en_US"],
    badges: ["Manga", "Manhwa", "Manhua"],
    developers: [
      { name: "Lucifers Circle", github: "https://github.com/LucifersCircle" },
      { name: "Inkdex", github: "https://github.com/inkdex" },
    ],
  };

  readonly config: SourceConfig = {
    cloudflareResolutionURL: DOMAIN,
    owningLinks: ["mangataro.org"],
  };

  async getSectionsForPage(link: PageLink): Promise<PageSection[]> {
    const response = await client.get(`${DOMAIN}/home`);
    const homepage = parseHomepage(await response.text());

    const sections: PageSection[] = [
      { id: "featured", title: "Featured", items: homepage.featured },
      { id: "recent", title: "Recently Added", items: homepage.recent },
      { id: "popular-chapters", title: "Popular Chapters · Today" },
      { id: "reading", title: "Manga by Status · Reading" },
      { id: "followed-new", title: "Most Followed New Manga · 7 Days" },
      { id: "followed", title: "Most Followed Manga · Today" },
      { id: "popular", title: "Popular Manga", items: homepage.popular },
      { id: "highscore", title: "High Score Manga", items: homepage.highscore },
      { id: "completed", title: "Completed", items: homepage.completed },
    ];

    return sections.map((section) => ({
      ...section,
      style: SectionStyle.SimpleSingleRow,
      items: section.items && filterByRating(section.items, link.context),
    }));
  }

  async resolvePageSection(link: PageLink, sectionId: string): Promise<ResolvedPageSection> {
    const feed = FEEDS[sectionId];
    if (!feed) throw new Error(`No section found with the ID ${sectionId}`);

    const response = await client.get(`${DOMAIN}/auth/${feed.path}`, { params: feed.params });
    const items = parseFeed(await response.json<FeedResponse>());

    return { items: filterByRating(items, link.context) };
  }

  async getSearchForm(): Promise<SearchForm> {
    const response = await client.get(`${DOMAIN}/browse`);
    const { genres, types, statuses, years } = parseFilterOptions(await response.text());

    return {
      sections: [
        SearchListSection({
          children: [
            SearchMultiPickerSheet({ id: "genres", title: "Tags", options: genres }),
            SearchMenuPicker({
              id: "genreMatchMode",
              title: "Match Tags",
              options: GENRE_MATCH_OPTIONS,
            }),
            SearchMultiPickerSheet({ id: "types", title: "Type", options: types }),
            SearchMultiPickerSheet({ id: "statuses", title: "Status", options: statuses }),
            SearchMultiPickerSheet({ id: "years", title: "Original Year", options: years }),
          ],
        }),
        SearchSortSection({ header: "Sort" }),
      ],
    };
  }

  async getSortOptions(): Promise<SortOption[]> {
    return SORT_OPTIONS;
  }

  async search(request: SearchRequest<Filters>): Promise<PagedSearchResult> {
    const { page, query, filters, sort, context } = request;
    const serialize = (options: Option[] = []): string =>
      JSON.stringify(options.map(({ id }) => id));

    const response = await client.post(
      `${DOMAIN}/wp-json/manga/v1/load`,
      Body.json({
        page,
        search: query?.trim() ?? "",
        genres: serialize(filters?.genres),
        types: serialize(filters?.types),
        statuses: serialize(filters?.statuses),
        years: serialize(filters?.years),
        genreMatchMode: filters?.genreMatchMode?.id ?? "any",
        sort: sort?.id ?? "post_desc",
      }),
    );
    const items = await response.json<SearchItem[]>();

    return {
      results: filterByRating(parseSearchResults(items), context),
      isLastPage: items.length === 0,
    };
  }

  async getContent(contentId: string): Promise<Content> {
    const [details, browse] = await Promise.all([
      client.get(`${DOMAIN}/manga/${contentId}`),
      client.get(`${DOMAIN}/browse`),
    ]);
    const { genres } = parseFilterOptions(await browse.text());

    return parseContent(await details.text(), genres);
  }

  async getChapters(contentId: string): Promise<Chapter[]> {
    const details = await client.get(`${DOMAIN}/manga/${contentId}`);
    const mangaId = parseMangaId(await details.text());
    const chapters: Omit<Chapter, "index">[] = [];

    let offset = 0;
    let hasNextPage = true;
    while (hasNextPage) {
      const response = await client.get(`${DOMAIN}/auth/manga-chapters`, {
        params: {
          manga_id: mangaId,
          offset,
          limit: CHAPTERS_PAGE_SIZE,
          order: "ASC",
          ...(await createChaptersToken()),
        },
      });
      const body = await response.json<ChaptersResponse>();

      chapters.push(...parseChapters(body));
      offset += CHAPTERS_PAGE_SIZE;
      hasNextPage = body.has_more ?? false;
    }

    return chapters.map((chapter, index) => ({ ...chapter, index }));
  }

  async getChapterData(_contentId: string, chapterId: string): Promise<ChapterData> {
    try {
      const response = await client.get(`${DOMAIN}/auth/chapter-content`, {
        params: { chapter_id: chapterId },
      });

      return { pages: parseChapterPages(await response.json<ChapterContentResponse>()) };
    } catch (error) {
      // The chapter list still has chapters that the website removed
      if (error instanceof HttpStatusError && error.response.status === 404) {
        throw new Error("Chapter not available, MangaTaro lists it but no longer has its pages");
      }
      throw error;
    }
  }

  async handleURL(url: string): Promise<DeepLinkContext | null> {
    const id = url.match(/\/manga\/([^/?#]+)/)?.[1];
    if (!id) return null;

    const { title, cover, contentRating, webUrl } = await this.getContent(id);

    return { content: { id, title, cover, contentRating, webUrl } };
  }

  getCoverTransport(): HttpClient {
    return imageClient;
  }

  getPageTransport(): HttpClient {
    return imageClient;
  }
}
