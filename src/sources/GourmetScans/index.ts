/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */
/* Copyright © 2026 Inkdex. Adapted from madara-extensions, see THIRD_PARTY_NOTICES.md */

import {
  CatalogRating,
  SearchListSection,
  SearchMenuPicker,
  SearchSortSection,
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
import { DOMAIN, SECTIONS, SORT_OPTIONS, type Filters } from "./models";
import { client, imageClient } from "./network";
import {
  parseChapterPages,
  parseChapters,
  parseContent,
  parseGenres,
  parseTitles,
} from "./parsers";

export class Target
  implements ContentSource, PageLinkResolver, CoverRequestHandler, PageRequestHandler
{
  readonly info: SourceInfo = {
    id: "GourmetScans",
    name: "GourmetScans",
    version: "0.0.1-alpha.9",
    description: "Extension that pulls content from gourmetsupremacy.com.",
    thumbnail: "GourmetScans.png",
    website: DOMAIN,
    rating: CatalogRating.MIXED,
    supportedLanguages: ["en_US"],
    badges: ["Manga", "Manhwa"],
    developers: [
      { name: "Lucifers Circle", github: "https://github.com/LucifersCircle" },
      { name: "Inkdex", github: "https://github.com/inkdex" },
    ],
  };

  readonly config: SourceConfig = {
    cloudflareResolutionURL: DOMAIN,
    owningLinks: ["gourmetsupremacy.com"],
  };

  async getSectionsForPage(_link: PageLink): Promise<PageSection[]> {
    return SECTIONS;
  }

  async resolvePageSection(link: PageLink, sectionId: string): Promise<ResolvedPageSection> {
    const request = { page: 1, listId: sectionId, context: link.context };
    const { results, isLastPage } = await this.search(request);

    return { items: results, viewMoreLink: isLastPage ? undefined : { request } };
  }

  async getSearchForm(): Promise<SearchForm> {
    const response = await client.get(`${DOMAIN}/`, { params: { s: "", post_type: "wp-manga" } });

    return {
      sections: [
        SearchListSection({
          children: [
            SearchMenuPicker({
              id: "genres",
              title: "Genre",
              options: parseGenres(await response.text()),
            }),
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
    const { page, listId, query, filters, sort, context } = request;

    const path = page > 1 ? `page/${page}/` : "";
    const response = listId
      ? await client.get(`${DOMAIN}/tag/${listId}/${path}`)
      : await client.get(`${DOMAIN}/${path}`, {
          params: {
            // The website doesn't find titles with curly quotes
            s: (query ?? "").trim().replace(/[‘’]/g, "'").replace(/[“”]/g, '"'),
            post_type: "wp-manga",
            m_orderby: sort?.id ?? "latest",
            "genre[]": filters?.genres?.id || [],
          },
        });
    const { items, hasNextPage } = parseTitles(await response.text());

    return { results: filterByRating(items, context), isLastPage: !hasNextPage };
  }

  async getContent(contentId: string): Promise<Content> {
    const response = await client.get(`${DOMAIN}/project/${contentId}/`);

    return parseContent(await response.text());
  }

  async getChapters(contentId: string): Promise<Chapter[]> {
    const response = await client.get(`${DOMAIN}/project/${contentId}/`);

    return parseChapters(await response.text());
  }

  async getChapterData(contentId: string, chapterId: string): Promise<ChapterData> {
    const response = await client.get(`${DOMAIN}/project/${contentId}/${chapterId}/`);

    return { pages: await parseChapterPages(await response.text()) };
  }

  async handleURL(url: string): Promise<DeepLinkContext | null> {
    const id = url.match(/\/project\/([^/?#]+)/)?.[1];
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
