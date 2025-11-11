// Copyright (c) 2022 Cloudflare, Inc.
// Licensed under the APACHE LICENSE, VERSION 2.0 license found in the LICENSE file or at http://www.apache.org/licenses/LICENSE-2.0

export type ResourceValues = string | number | boolean | null | any[] | Record<string, any>;
export type ResourceRecord = Record<string, ResourceValues>;

export interface Project {
  id: string;
  name: string;
  subdomain: string;
  script_content: string;
  assets?: string;
  created_on: string;
  modified_on: string;
}
