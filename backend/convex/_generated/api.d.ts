/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as brand from "../brand.js";
import type * as builder from "../builder.js";
import type * as crons from "../crons.js";
import type * as files from "../files.js";
import type * as freeAi from "../freeAi.js";
import type * as github from "../github.js";
import type * as http from "../http.js";
import type * as iosTemplate from "../iosTemplate.js";
import type * as messages from "../messages.js";
import type * as models from "../models.js";
import type * as projects from "../projects.js";
import type * as providers from "../providers.js";
import type * as render from "../render.js";
import type * as skills from "../skills.js";
import type * as system from "../system.js";
import type * as tokens from "../tokens.js";
import type * as versions from "../versions.js";
import type * as voice from "../voice.js";
import type * as worker from "../worker.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  brand: typeof brand;
  builder: typeof builder;
  crons: typeof crons;
  files: typeof files;
  freeAi: typeof freeAi;
  github: typeof github;
  http: typeof http;
  iosTemplate: typeof iosTemplate;
  messages: typeof messages;
  models: typeof models;
  projects: typeof projects;
  providers: typeof providers;
  render: typeof render;
  skills: typeof skills;
  system: typeof system;
  tokens: typeof tokens;
  versions: typeof versions;
  voice: typeof voice;
  worker: typeof worker;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
