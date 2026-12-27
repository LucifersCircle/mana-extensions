/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Inkdex; Copyright © 2026 Lucifers Circle */

import {
  CatalogRating,
  SearchListSection,
  SearchMenuPicker,
  SearchSortSection,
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
  CHAPTERS_PAGE_SIZE,
  DOMAIN,
  DOMAIN_API,
  PAGE_SIZE,
  SECTIONS,
  SORT_OPTIONS,
  STATUS_OPTIONS,
  TYPE_OPTIONS,
  type ChapterResponse,
  type ChaptersResponse,
  type Filters,
  type Genre,
  type HomeResponse,
  type SeriesDetails,
  type SeriesListResponse,
} from "./models";
import { client, imageClient } from "./network";
import {
  parseChapterPages,
  parseChapters,
  parseContent,
  parseGenres,
  parseSeries,
  parseSeriesList,
} from "./parsers";

export class Target
  implements ContentSource, PageLinkResolver, CoverRequestHandler, PageRequestHandler
{
  readonly info: SourceInfo = {
    id: "QiScans",
    name: "QiScans",
    version: "0.0.1-alpha.4",
    description: "Extension that pulls content from qimanhwa.com.",
    thumbnail: "QiScans.png",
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
    // Only the API has a challenge that can be completed
    cloudflareResolutionURL: `${DOMAIN_API}/home`,
    owningLinks: ["qimanhwa.com"],
  };

  async getSectionsForPage(link: PageLink): Promise<PageSection[]> {
    const response = await client.get(`${DOMAIN_API}/home`);
    const home = await response.json<HomeResponse>();

    return SECTIONS.map(({ id, title }) => ({
      id,
      title,
      style: SectionStyle.SimpleSingleRow,
      items: filterByRating(parseSeriesList(home[id] ?? []), link.context),
    }));
  }

  async resolvePageSection(_link: PageLink, sectionId: string): Promise<ResolvedPageSection> {
    throw new Error(`Unknown section: ${sectionId}`);
  }

  async getSearchForm(): Promise<SearchForm> {
    const response = await client.get(`${DOMAIN_API}/series/genres`);

    return {
      sections: [
        SearchListSection({
          footer: "The website ignores filters and sorting when searching for a title.",
          children: [
            SearchMenuPicker({
              id: "genres",
              title: "Genre",
              options: parseGenres(await response.json<Genre[]>()),
            }),
            SearchMenuPicker({ id: "status", title: "Status", options: STATUS_OPTIONS }),
            SearchMenuPicker({ id: "type", title: "Type", options: TYPE_OPTIONS }),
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
    const { page, filters, sort, context } = request;
    const query = request.query?.trim();

    const params: Record<string, string | number> = { page, perPage: PAGE_SIZE };
    if (query) {
      params.q = query;
    } else {
      params.sort = sort?.id ?? "latest";
      if (filters?.genres) params.genre = filters.genres.id;
      if (filters?.status) params.status = filters.status.id;
      if (filters?.type) params.type = filters.type.id;
    }

    const response = await client.get(`${DOMAIN_API}/series${query ? "/search" : ""}`, { params });
    const { data } = await response.json<SeriesListResponse>();

    return {
      results: filterByRating(parseSeriesList(data), context),
      isLastPage: data.length < PAGE_SIZE,
    };
  }

  async getContent(contentId: string): Promise<Content> {
    const [series, genres] = await Promise.all([
      client.get(`${DOMAIN_API}/series/${encodeURIComponent(contentId)}`),
      client.get(`${DOMAIN_API}/series/genres`),
    ]);

    return parseContent(await series.json<SeriesDetails>(), await genres.json<Genre[]>());
  }

  async getChapters(contentId: string): Promise<Chapter[]> {
    const chapters: Omit<Chapter, "index">[] = [];

    let page: number | null = 1;
    while (page !== null) {
      const response = await client.get(
        `${DOMAIN_API}/series/${encodeURIComponent(contentId)}/chapters`,
        { params: { page, perPage: CHAPTERS_PAGE_SIZE, sort: "desc" } },
      );
      const body: ChaptersResponse = await response.json<ChaptersResponse>();

      chapters.push(...parseChapters(body));
      page = body.next;
    }

    return chapters
      .toSorted((a, b) => a.number - b.number)
      .map((chapter, index) => ({
        ...chapter,
        index,
        webUrl: `${DOMAIN}/series/${encodeURIComponent(contentId)}/${encodeURIComponent(chapter.chapterId)}`,
      }));
  }

  async getChapterData(contentId: string, chapterId: string): Promise<ChapterData> {
    const response = await client.get(
      `${DOMAIN_API}/series/${encodeURIComponent(contentId)}/chapters/${encodeURIComponent(chapterId)}`,
    );

    return { pages: parseChapterPages(await response.json<ChapterResponse>()) };
  }

  async handleURL(url: string): Promise<DeepLinkContext | null> {
    const slug = url.match(/\/series\/([^/?#]+)/)?.[1];
    if (!slug) return null;

    const response = await client.get(`${DOMAIN_API}/series/${slug}`);

    return { content: parseSeries(await response.json<SeriesDetails>()) };
  }

  getCoverTransport(): HttpClient {
    return imageClient;
  }

  getPageTransport(): HttpClient {
    return imageClient;
  }
}
