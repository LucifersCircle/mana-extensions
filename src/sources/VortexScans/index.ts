/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */

import {
  CatalogRating,
  SearchExcludableMultiPickerSheet,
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
  SORT_OPTIONS,
  STATUS_OPTIONS,
  TYPE_OPTIONS,
  type ChaptersResponse,
  type CollectionResponse,
  type CollectionsResponse,
  type Filters,
  type Genre,
  type PostResponse,
  type PostsResponse,
} from "./models";
import { client, imageClient } from "./network";
import {
  parseChapterPages,
  parseChapters,
  parseCollections,
  parseContent,
  parseGenres,
  parseHomepage,
  parsePost,
  parsePosts,
} from "./parsers";

export class Target
  implements ContentSource, PageLinkResolver, CoverRequestHandler, PageRequestHandler
{
  readonly info: SourceInfo = {
    id: "VortexScans",
    name: "VortexScans",
    version: "0.0.1-alpha.20",
    description: "Extension that pulls content from vortexscans.org.",
    thumbnail: "VortexScans.png",
    website: DOMAIN,
    rating: CatalogRating.MIXED,
    supportedLanguages: ["en_US"],
    badges: ["Manga", "Manhua", "Manhwa"],
    developers: [{ name: "Lucifers Circle", github: "https://github.com/LucifersCircle" }],
  };

  readonly config: SourceConfig = {
    cloudflareResolutionURL: DOMAIN,
    owningLinks: ["vortexscans.org"],
  };

  async getSectionsForPage(_link: PageLink): Promise<PageSection[]> {
    const response = await client.get(`${DOMAIN_API}/collections`);
    const collections = parseCollections(await response.json<CollectionsResponse>());

    return [
      { id: "featured", title: "Featured", style: SectionStyle.SimpleHeroPaged },
      { id: "popular-today", title: "Popular Today", style: SectionStyle.SimpleSingleRow },
      { id: "pinned", title: "Pinned Series", style: SectionStyle.SimpleSingleRow },
      { id: "latestUpdatePinned", title: "Latest", style: SectionStyle.DetailedTripleRowPaged },
      { id: "new", title: "New", style: SectionStyle.SimpleSingleRow },
      { id: "most-popular", title: "Most Popular", style: SectionStyle.SimpleSingleRow },
      ...collections.map(({ id, title }) => ({
        id: `collection:${id}`,
        title,
        style: SectionStyle.SimpleSingleRow,
      })),
    ];
  }

  async resolvePageSection(link: PageLink, sectionId: string): Promise<ResolvedPageSection> {
    if (sectionId === "featured" || sectionId === "popular-today") {
      const response = await client.get(DOMAIN);
      const { featured, popularToday } = parseHomepage(await response.text());
      const items = sectionId === "featured" ? featured : popularToday;

      return { items: filterByRating(items, link.context) };
    }

    const request = { page: 1, listId: sectionId, context: link.context };
    const { results, isLastPage } = await this.search(request);

    return { items: results, viewMoreLink: isLastPage ? undefined : { request } };
  }

  async getSearchForm(): Promise<SearchForm> {
    const response = await client.get(`${DOMAIN_API}/genres`);

    return {
      sections: [
        SearchListSection({
          children: [
            SearchExcludableMultiPickerSheet({
              id: "genres",
              title: "Genres",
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
    const { page, listId, query, filters, sort, context } = request;

    if (listId?.startsWith("collection:")) {
      const slug = listId.slice("collection:".length);
      const response = await client.get(`${DOMAIN_API}/collections/${slug}`);
      const { collection } = await response.json<CollectionResponse>();
      const items = parsePosts(collection.works.map(({ post }) => post));

      return { results: filterByRating(items, context), isLastPage: true };
    }

    const isTag = listId !== undefined && listId !== "most-popular";
    const params: Record<string, string | number> = { page, perPage: PAGE_SIZE };
    if (isTag) {
      params.isNovel = "false";
      params.tag = listId;
    } else {
      params.orderBy = listId ? "totalViews" : (sort?.id ?? "lastChapterAddedAt");
      params.orderDirection = sort?.ascending ? "asc" : "desc";
      if (query?.trim()) params.searchTerm = query.trim();
      if (filters?.status) params.seriesStatus = filters.status.id;
      if (filters?.type) params.seriesType = filters.type.id;
      if (filters?.genres?.included.length) {
        params.genreIds = filters.genres.included.map(({ id }) => id).join(",");
      }
      if (filters?.genres?.excluded.length) {
        params.excludedGenreIds = filters.genres.excluded.map(({ id }) => id).join(",");
      }
    }

    const response = await client.get(`${DOMAIN_API}/${isTag ? "posts" : "query"}`, { params });
    const { posts, totalCount } = await response.json<PostsResponse>();

    return {
      results: filterByRating(parsePosts(posts), context),
      isLastPage: page * PAGE_SIZE >= totalCount,
    };
  }

  async getContent(contentId: string): Promise<Content> {
    const response = await client.get(`${DOMAIN_API}/post`, {
      params: { postId: this.getPostId(contentId) },
    });
    const { post } = await response.json<PostResponse>();
    if (!post) throw new Error(`No title found with the ID ${contentId}`);

    return parseContent(post);
  }

  async getChapters(contentId: string): Promise<Chapter[]> {
    const chapters: Omit<Chapter, "index">[] = [];

    let skip = 0;
    let hasNextPage = true;
    while (hasNextPage) {
      const response = await client.get(`${DOMAIN_API}/chapters`, {
        params: {
          postId: this.getPostId(contentId),
          skip,
          take: CHAPTERS_PAGE_SIZE,
          order: "asc",
        },
      });
      const body = await response.json<ChaptersResponse>();

      chapters.push(...parseChapters(body));
      skip += CHAPTERS_PAGE_SIZE;
      hasNextPage = skip < body.totalChapterCount;
    }

    return chapters.map((chapter, index) => ({ ...chapter, index }));
  }

  async getChapterData(contentId: string, chapterId: string): Promise<ChapterData> {
    // The API only returns the pages of a chapter to users who are logged in, and the website
    // needs the slug of the chapter instead of its ID
    const chapters = await this.getChapters(contentId);
    const webUrl = chapters.find((chapter) => chapter.chapterId === chapterId)?.webUrl;
    if (!webUrl) throw new Error(`No chapter found with the ID ${chapterId}`);

    const response = await client.get(webUrl);

    return { pages: parseChapterPages(await response.text()) };
  }

  async handleURL(url: string): Promise<DeepLinkContext | null> {
    const postSlug = url.match(/\/series\/([^/?#]+)/)?.[1];
    if (!postSlug) return null;

    const response = await client.get(`${DOMAIN_API}/post`, {
      params: { postSlug: decodeURIComponent(postSlug) },
    });
    const { post } = await response.json<PostResponse>();

    return post ? { content: parsePost(post) } : null;
  }

  getCoverTransport(): HttpClient {
    return imageClient;
  }

  getPageTransport(): HttpClient {
    return imageClient;
  }

  // The content ID is "id:slug", while titles saved by the first versions use "/" or "|"
  private getPostId(contentId: string): string {
    return contentId.split(/[:/|]/)[0] ?? "";
  }
}
