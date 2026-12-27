/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */

import {
  CatalogRating,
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
  type SearchRequest,
  type SourceConfig,
  type SourceInfo,
} from "@mana-app/types";

import { filterByRating } from "../../shared/ratings";
import {
  DOMAIN,
  DOMAIN_API,
  PAGE_SIZE,
  type EpisodeResponse,
  type WorkListResponse,
  type WorkResponse,
} from "./models";
import { client, imageClient } from "./network";
import { parseChapterPages, parseChapters, parseContent, parseWorkList } from "./parsers";

export class Target
  implements ContentSource, PageLinkResolver, CoverRequestHandler, PageRequestHandler
{
  readonly info: SourceInfo = {
    id: "Marumaru",
    name: "Marumaru",
    version: "0.0.1-alpha.11",
    description: "Extension that pulls content from marumaru123.com.",
    thumbnail: "Marumaru.png",
    website: DOMAIN,
    rating: CatalogRating.MIXED,
    supportedLanguages: ["ko_KR"],
    badges: ["Manga"],
    developers: [{ name: "Lucifers Circle", github: "https://github.com/LucifersCircle" }],
  };

  readonly config: SourceConfig = {
    cloudflareResolutionURL: DOMAIN,
    owningLinks: ["marumaru123.com"],
  };

  async getSectionsForPage(_link: PageLink): Promise<PageSection[]> {
    return [{ id: "catalog", title: "Manga", style: SectionStyle.SimpleSingleRow }];
  }

  async resolvePageSection(link: PageLink, _sectionId: string): Promise<ResolvedPageSection> {
    const request = { page: 1, context: link.context };
    const { results, isLastPage } = await this.search(request);

    return { items: results, viewMoreLink: isLastPage ? undefined : { request } };
  }

  async search({ page, query, context }: SearchRequest): Promise<PagedSearchResult> {
    const title = query?.trim();
    // The first page of the website is 0
    const response = title
      ? await client.get(`${DOMAIN}/api/search`, {
          params: { q: title, page: page - 1, media: "MANHWA", sort: "LATEST" },
        })
      : await client.get(`${DOMAIN}/api/works`, {
          params: { mediaType: "MANHWA", page: page - 1, size: PAGE_SIZE },
        });
    const { results, isLastPage } = parseWorkList(await response.json<WorkListResponse>());

    return { results: filterByRating(results, context), isLastPage };
  }

  async getContent(contentId: string): Promise<Content> {
    const response = await client.get(`${DOMAIN_API}/works/${contentId}`);

    return parseContent(await response.json<WorkResponse>());
  }

  async getChapters(contentId: string): Promise<Chapter[]> {
    const response = await client.get(`${DOMAIN_API}/works/${contentId}`);

    return parseChapters(await response.json<WorkResponse>());
  }

  async getChapterData(_contentId: string, chapterId: string): Promise<ChapterData> {
    const response = await client.get(`${DOMAIN_API}/episodes/${chapterId}`);

    return { pages: parseChapterPages(await response.json<EpisodeResponse>()) };
  }

  async handleURL(url: string): Promise<DeepLinkContext | null> {
    const id = url.match(/\/manhwa\/(\d+)/)?.[1];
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
