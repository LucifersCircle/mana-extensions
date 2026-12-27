/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */

import {
  CatalogRating,
  SearchListSection,
  SearchMenuPicker,
  SearchMultiPickerSheet,
  SearchSortSection,
  SearchTextField,
  SectionStyle,
  type Chapter,
  type ChapterData,
  type Content,
  type ContentSource,
  type CoverRequestHandler,
  type DeepLinkContext,
  type HttpClient,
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
  ADULT_OPTIONS,
  CONDITION_OPTIONS,
  DOMAIN,
  PAGE_SIZE,
  SORT_OPTIONS,
  STATUS_OPTIONS,
  type Filters,
} from "./models";
import { client, imageClient } from "./network";
import {
  parseChapterPages,
  parseChapters,
  parseContent,
  parseGenres,
  parseSearchResults,
} from "./parsers";

export class Target
  implements ContentSource, PageLinkResolver, CoverRequestHandler, PageRequestHandler
{
  readonly info: SourceInfo = {
    id: "MangaSushi",
    name: "MangaSushi",
    version: "0.0.1-alpha.14",
    description: "Extension that pulls content from mangasushi.org.",
    thumbnail: "MangaSushi.png",
    website: DOMAIN,
    rating: CatalogRating.MIXED,
    supportedLanguages: ["en_US"],
    badges: ["Manga"],
    developers: [{ name: "Lucifers Circle", github: "https://github.com/LucifersCircle" }],
  };

  readonly config: SourceConfig = {
    cloudflareResolutionURL: DOMAIN,
    owningLinks: ["mangasushi.org"],
  };

  async getSectionsForPage(_link: PageLink): Promise<PageSection[]> {
    return [
      { id: "popular", title: "Popular Series", style: SectionStyle.SimpleSingleRow },
      { id: "latest", title: "What's New", style: SectionStyle.SimpleSingleRow },
    ];
  }

  async resolvePageSection(link: PageLink, sectionId: string): Promise<ResolvedPageSection> {
    const request = { page: 1, listId: sectionId, context: link.context };
    const { results, isLastPage } = await this.search(request);

    return { items: results, viewMoreLink: isLastPage ? undefined : { request } };
  }

  async getSearchForm(): Promise<SearchForm> {
    const response = await client.get(DOMAIN, { params: { s: "", post_type: "wp-manga" } });

    return {
      sections: [
        SearchListSection({
          children: [
            SearchMultiPickerSheet({
              id: "genres",
              title: "Genres",
              options: parseGenres(await response.text()),
            }),
            SearchMenuPicker({
              id: "condition",
              title: "Genres condition",
              options: CONDITION_OPTIONS,
            }),
            SearchTextField({ id: "author", title: "Author" }),
            SearchTextField({ id: "artist", title: "Artist" }),
            SearchTextField({ id: "release", title: "Year of Released", placeholder: "Year" }),
            SearchMultiPickerSheet({ id: "status", title: "Status", options: STATUS_OPTIONS }),
            SearchMenuPicker({ id: "adult", title: "Adult content", options: ADULT_OPTIONS }),
          ],
        }),
        SearchSortSection({ header: "Order by" }),
      ],
    };
  }

  async getSortOptions(): Promise<SortOption[]> {
    return SORT_OPTIONS;
  }

  async search(request: SearchRequest<Filters>): Promise<PagedSearchResult> {
    const { page, listId, query, filters, sort, context } = request;

    // The popular titles on the homepage are the first ones of this order, but without genres
    const order = listId === "popular" ? "trending" : (listId ?? sort?.id ?? "relevance");
    const adult = filters?.adult?.id ?? "all";

    const response = await client.get(`${DOMAIN}/page/${page}/`, {
      params: {
        // The website doesn't find titles with curly quotes, while it does display them
        s: (query ?? "").trim().replace(/[‘’]/g, "'").replace(/[“”]/g, '"'),
        post_type: "wp-manga",
        m_orderby: order === "relevance" ? "" : order,
        op: filters?.condition?.id === "and" ? "1" : "",
        author: filters?.author?.trim() ?? "",
        artist: filters?.artist?.trim() ?? "",
        release: filters?.release?.trim() ?? "",
        adult: adult === "all" ? "" : adult,
        "genre[]": (filters?.genres ?? []).map(({ id }) => id),
        "status[]": (filters?.status ?? []).map(({ id }) => id),
      },
    });
    const { items, total } = parseSearchResults(await response.text());

    return { results: filterByRating(items, context), isLastPage: page * PAGE_SIZE >= total };
  }

  async getContent(contentId: string): Promise<Content> {
    const response = await client.get(`${DOMAIN}/manga/${contentId}/`);

    return parseContent(await response.text());
  }

  async getChapters(contentId: string): Promise<Chapter[]> {
    const response = await client.post(`${DOMAIN}/manga/${contentId}/ajax/chapters/`);

    return parseChapters(await response.text()).map((chapter, index) => ({ ...chapter, index }));
  }

  async getChapterData(contentId: string, chapterId: string): Promise<ChapterData> {
    const response = await client.get(`${DOMAIN}/manga/${contentId}/${chapterId}/`);

    return { pages: parseChapterPages(await response.text()) };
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
