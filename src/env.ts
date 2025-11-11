// Copyright (c) 2022 Cloudflare, Inc.
// Licensed under the APACHE LICENSE, VERSION 2.0 license found in the LICENSE file or at http://www.apache.org/licenses/LICENSE-2.0

/*
 * Available bindings -- defined in wrangler.toml
 */
export type Env = {
  dispatcher: Dispatcher;
  DB: object;
  DISPATCH_NAMESPACE_NAME: string;
  ACCOUNT_ID: string;
  DISPATCH_NAMESPACE_API_TOKEN: string;
  BUILDER_DOMAIN?: string;
  APPS_DOMAIN?: string;
}

interface Dispatcher {
  /*
   * GET call on dispatcher
   * scriptName: name of the script
   * init: a request to init
   * getOptions: to set custom limits on the dispatch worker
   */
  get: (
    scriptName: string,
    args?: unknown,
    getOptions?: {
      limits?: { cpuMs?: number; memory?: number };
      outbound?: string;
    },
  ) => Worker;
}

interface Worker {
  fetch: (request: Request) => Promise<Response>;
}
