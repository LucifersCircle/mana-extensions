/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Copyright © 2026 Lucifers Circle */

// The website regularly moves to a new number
export const DOMAIN = "https://marumaru123.com";
export const DOMAIN_API = "https://api.storagewebtoon.store/api/v1/reader/A2";

export const PAGE_SIZE = 49;

export type WorkListResponse = {
  items?: {
    id: number;
    title: string;
    adult: boolean;
    coverUrl: string | null;
    thumbUrl: string | null;
  }[];
  total: number;
  page: number;
  size: number;
};

export type WorkResponse = {
  item?: {
    id: number;
    title: string;
    adult: boolean;
    status_code: string;
    author: string | null;
    // Separated by commas
    genres: string | null;
    cover_url: string | null;
  };
  synopsis: string | null;
  episodes?: {
    id: number;
    number: number;
    title: string;
    published_at: string;
    ready?: boolean;
  }[];
};

export type EpisodeResponse = {
  item?: { body?: { kind: string; url: string }[] };
};
