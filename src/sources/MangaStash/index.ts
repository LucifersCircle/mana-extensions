/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */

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
import { DOMAIN, FILTERS, SORT_OPTIONS, type Filters } from "./models";
import { client, imageClient, pageClient, requirePageAccess } from "./network";
import { parseChapterPages, parseContent, parseHome, parseTitleList } from "./parsers";

export class Target
  implements ContentSource, PageLinkResolver, CoverRequestHandler, PageRequestHandler
{
  readonly info: SourceInfo = {
    id: "MangaStash",
    name: "MangaStash",
    version: "0.0.1-alpha.9",
    description: "Extension that pulls content from mangastash.org.",
    thumbnail: "MangaStash.png",
    website: DOMAIN,
    rating: CatalogRating.MIXED,
    supportedLanguages: ["en_US"],
    badges: ["Manga", "Manhwa", "Manhua"],
    developers: [{ name: "Lucifers Circle", github: "https://github.com/LucifersCircle" }],
  };

  readonly config: SourceConfig = {
    cloudflareResolutionURL: DOMAIN,
    owningLinks: ["mangastash.org"],
  };

  async getSectionsForPage(_link: PageLink): Promise<PageSection[]> {
    return [
      { id: "popular", title: "Popular Now", style: SectionStyle.SimpleSingleRow },
      { id: "latest", title: "Latest Updates", style: SectionStyle.SimpleSingleRow },
    ];
  }

  async resolvePageSection(link: PageLink, sectionId: string): Promise<ResolvedPageSection> {
    const response = await client.get(DOMAIN);
    const { popular, latest } = parseHome(await response.text());
    if (sectionId === "popular") return { items: filterByRating(popular, link.context) };

    return {
      items: filterByRating(latest, link.context),
      viewMoreLink: { request: { page: 1, listId: "latest", context: link.context } },
    };
  }

  async getSearchForm(): Promise<SearchForm> {
    return {
      sections: [
        SearchListSection({
          children: FILTERS.map(({ id, title, options }) =>
            id === "rating"
              ? SearchMenuPicker({ id, title, options })
              : SearchMultiPickerSheet({ id, title, options }),
          ),
        }),
        SearchSortSection({ header: "Sort", footer: "Search results are sorted by relevance." }),
      ],
    };
  }

  async getSortOptions(): Promise<SortOption[]> {
    return SORT_OPTIONS;
  }

  async search(request: SearchRequest<Filters>): Promise<PagedSearchResult> {
    const { page, listId, query, filters, sort, context } = request;
    const title = query?.trim();

    const params: Record<string, string | number | string[]> = { page };
    for (const { id, parameter } of FILTERS) {
      const ids = [filters?.[id] ?? []].flat().map((option) => option.id);
      if (ids.length > 0) params[parameter] = ids;
    }

    // Only the browse page supports filters, while the search page has more relevant results
    const path = title && Object.keys(params).length === 1 ? "search" : "browse/";
    if (title) params.q = title;
    else params.sort = listId ?? sort?.id ?? "latest";

    const response = await client.get(`${DOMAIN}/${path}`, { params });
    const { items, hasNextPage } = parseTitleList(await response.text());

    return { results: filterByRating(items, context), isLastPage: !hasNextPage };
  }

  async getContent(contentId: string): Promise<Content> {
    const webUrl = `${DOMAIN}/${contentId}/`;
    const response = await client.get(webUrl);

    return { ...parseContent(await response.text()), webUrl };
  }

  async getChapters(contentId: string): Promise<Chapter[]> {
    const { chapters } = await this.getContent(contentId);

    return chapters ?? [];
  }

  async getChapterData(_contentId: string, chapterId: string): Promise<ChapterData> {
    // The chapter ID includes the content ID, such as "one-piece-240tqg/chapter-1"
    const url = `${DOMAIN}/${chapterId}`;
    const response = await client.get(url);
    const pages = parseChapterPages(await response.text());
    const pageUrl = pages[0]?.url;
    if (!pageUrl) throw new Error("No pages found on the chapter page");
    await requirePageAccess(url, pageUrl);

    return { pages };
  }

  async handleURL(url: string): Promise<DeepLinkContext | null> {
    const contentId = url.match(
      /mangastash\.org\/(?!browse\/)([^/?#]+)\/(?:chapter-[^/?#]+)?(?:[?#]|$)/,
    )?.[1];
    if (!contentId) return null;

    const { title, cover, contentRating, webUrl } = await this.getContent(contentId);

    return { content: { id: contentId, title, cover, contentRating, webUrl } };
  }

  getCoverTransport(): HttpClient {
    return imageClient;
  }

  getPageTransport(): HttpClient {
    return pageClient;
  }
}
