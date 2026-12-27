/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */
/* Copyright 2024 Paperback Community. Adapted from the MIT-licensed code by nicartjay and
 * keiyoushi, see THIRD_PARTY_NOTICES.md */

import {
  CatalogRating,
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
  DOMAIN,
  PAGE_SIZE,
  SORT_OPTIONS,
  STATUS_OPTIONS,
  TYPE_OPTIONS,
  type ChaptersResponse,
  type Filters,
  type SearchResponse,
} from "./models";
import { client, imageClient } from "./network";
import {
  parseChapterPages,
  parseChapters,
  parseContent,
  parseGenres,
  parseSearchResults,
  parseSeriesUid,
} from "./parsers";

export class Target
  implements ContentSource, PageLinkResolver, CoverRequestHandler, PageRequestHandler
{
  readonly info: SourceInfo = {
    id: "GenzToons",
    name: "GenzToons",
    version: "0.0.1-alpha.5",
    description: "Extension that pulls content from genztoons.net.",
    thumbnail: "GenzToons.png",
    website: DOMAIN,
    rating: CatalogRating.MIXED,
    supportedLanguages: ["en_US"],
    badges: ["Manga", "Manhwa", "Manhua"],
    developers: [
      { name: "Lucifers Circle", github: "https://github.com/LucifersCircle" },
      { name: "nicartjay", github: "https://github.com/Nicartjay" },
      { name: "keiyoushi", github: "https://github.com/keiyoushi" },
    ],
  };

  readonly config: SourceConfig = {
    cloudflareResolutionURL: DOMAIN,
    // The website moved from genztoons.org, which redirects to the new domain
    owningLinks: ["genztoons.net", "genztoons.org"],
  };

  async getSectionsForPage(_link: PageLink): Promise<PageSection[]> {
    return [{ id: "catalog", title: "Comics", style: SectionStyle.SimpleSingleRow }];
  }

  async resolvePageSection(link: PageLink, _sectionId: string): Promise<ResolvedPageSection> {
    const request = { page: 1, context: link.context };
    const { results, isLastPage } = await this.search(request);

    return { items: results, viewMoreLink: isLastPage ? undefined : { request } };
  }

  async getSearchForm(): Promise<SearchForm> {
    const response = await client.get(`${DOMAIN}/`, { params: { browse: 1 } });

    return {
      sections: [
        SearchListSection({
          children: [
            SearchMultiPickerSheet({
              id: "genres",
              title: "Genres",
              options: parseGenres(await response.text()),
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
    const { page, query, filters, sort, context } = request;

    const response = await client.get(`${DOMAIN}/`, {
      params: {
        _ajax: "search",
        q: query?.trim() ?? "",
        sort: sort?.id ?? "latest",
        status: filters?.status?.id ?? "",
        type: filters?.type?.id ?? "",
        "tag[]": filters?.genres?.map(({ id }) => id) ?? [],
        offset: (page - 1) * PAGE_SIZE,
      },
    });
    const body = await response.json<SearchResponse>();

    return {
      results: filterByRating(parseSearchResults(body), context),
      isLastPage: !body.has_more,
    };
  }

  async getContent(contentId: string): Promise<Content> {
    const response = await client.get(`${DOMAIN}/${contentId}`);

    return parseContent(await response.text());
  }

  async getChapters(contentId: string): Promise<Chapter[]> {
    const response = await client.get(`${DOMAIN}/${contentId}`);
    const seriesUid = parseSeriesUid(await response.text());

    const chapters = await client.get(`${DOMAIN}/`, {
      params: { _chapters_html: 1, series_uid: seriesUid, series_slug: contentId },
    });

    return parseChapters(await chapters.json<ChaptersResponse>(), seriesUid);
  }

  async getChapterData(_contentId: string, chapterId: string): Promise<ChapterData> {
    const response = await client.get(`${DOMAIN}/${chapterId}/`);

    return { pages: parseChapterPages(await response.text()) };
  }

  async handleURL(url: string): Promise<DeepLinkContext | null> {
    // Links to the old domain start with "/series/"
    const id = url
      .match(/genztoons\.(?:net|org)\/(?:series\/)?([^/?#]+)/)?.[1]
      ?.replace(/-chapter-[\d.-]+$/, "");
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
