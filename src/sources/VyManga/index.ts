/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Inkdex; Copyright © 2026 Lucifers Circle */
/* Adapted from the VyManga extension by Popmango, see THIRD_PARTY_NOTICES.md */

import {
  CatalogRating,
  SearchExcludableMultiPickerSheet,
  SearchListSection,
  SearchMenuPicker,
  SearchSortSection,
  SearchTextField,
  SearchToggle,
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
import { DOMAIN, SORT_OPTIONS, STATUS_OPTIONS, TITLE_MATCH_OPTIONS, type Filters } from "./models";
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
    id: "VyManga",
    name: "VyManga",
    version: "0.0.1-alpha.4",
    description: "Extension that pulls content from mangavyvy.net.",
    thumbnail: "VyManga.png",
    website: DOMAIN,
    rating: CatalogRating.MIXED,
    supportedLanguages: ["en_US"],
    badges: ["Manga", "Manhua", "Manhwa"],
    developers: [
      { name: "Lucifers Circle", github: "https://github.com/LucifersCircle" },
      { name: "Popmango", github: "https://github.com/PoppingMangoSources" },
      { name: "Inkdex", github: "https://github.com/inkdex" },
    ],
  };

  readonly config: SourceConfig = {
    cloudflareResolutionURL: DOMAIN,
    owningLinks: ["mangavyvy.net", "mangavyvy.com"],
  };

  async getSectionsForPage(_link: PageLink): Promise<PageSection[]> {
    return [
      { id: "viewed", title: "Popular", style: SectionStyle.SimpleSingleRow },
      { id: "updated_at", title: "Latest Updates", style: SectionStyle.SimpleSingleRow },
      { id: "scored", title: "Top Rated", style: SectionStyle.SimpleSingleRow },
      { id: "created_at", title: "Newest", style: SectionStyle.SimpleSingleRow },
    ];
  }

  async resolvePageSection(link: PageLink, sectionId: string): Promise<ResolvedPageSection> {
    const request = { page: 1, listId: sectionId, context: link.context };
    const { results, isLastPage } = await this.search(request);

    return { items: results, viewMoreLink: isLastPage ? undefined : { request } };
  }

  async getSearchForm(): Promise<SearchForm> {
    const response = await client.get(`${DOMAIN}/search`);

    return {
      sections: [
        SearchListSection({
          children: [
            SearchExcludableMultiPickerSheet({
              id: "genres",
              title: "Genres",
              options: parseGenres(await response.text()),
            }),
            SearchMenuPicker({ id: "status", title: "Status", options: STATUS_OPTIONS }),
            SearchTextField({ id: "author", title: "Author" }),
            SearchMenuPicker({
              id: "searchType",
              title: "Title Match",
              options: TITLE_MATCH_OPTIONS,
            }),
            SearchToggle({ id: "searchDescription", title: "Also Search Descriptions" }),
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

    const params: Record<string, string | number | string[]> = {
      page,
      q: query?.trim() ?? "",
      sort: sort?.id ?? listId ?? "updated_at",
      sort_type: sort?.ascending ? "asc" : "desc",
      "genre[]": filters?.genres?.included.map(({ id }) => id) ?? [],
      "exclude_genre[]": filters?.genres?.excluded.map(({ id }) => id) ?? [],
    };
    if (filters?.status) params.completed = filters.status.id;
    if (filters?.author) params.author = filters.author;
    if (filters?.searchType) params.search_po = filters.searchType.id;
    if (filters?.searchDescription) params.check_search_desc = 1;

    const response = await client.get(`${DOMAIN}/search`, { params });
    const { items, hasNextPage } = parseSearchResults(await response.text());

    return { results: filterByRating(items, context), isLastPage: !hasNextPage };
  }

  async getContent(contentId: string): Promise<Content> {
    const [details, search] = await Promise.all([
      client.get(`${DOMAIN}/manga/${contentId}`),
      client.get(`${DOMAIN}/search`),
    ]);

    return parseContent(await details.text(), parseGenres(await search.text()));
  }

  async getChapters(contentId: string): Promise<Chapter[]> {
    const response = await client.get(`${DOMAIN}/manga/${contentId}`);

    return parseChapters(await response.text());
  }

  async getChapterData(contentId: string, chapterId: string): Promise<ChapterData> {
    // The link to the reader changes on every visit
    const chapters = await this.getChapters(contentId);
    const webUrl = chapters.find((chapter) => chapter.chapterId === chapterId)?.webUrl;
    if (!webUrl) throw new Error(`No chapter found with the ID ${chapterId}`);

    const response = await client.get(webUrl, { params: { view: 0 } });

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
