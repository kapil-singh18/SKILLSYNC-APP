import { SEARCH_TYPE_TIMEOUT_MS } from '../config/search.js';
import { runGlobalSearch } from '../services/searchService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

export function createSearchController({
  searchTypeTimeoutMs = SEARCH_TYPE_TIMEOUT_MS,
  searchTypeRunners,
} = {}) {
  return {
    search: asyncHandler(async (req, res) => {
      const data = await runGlobalSearch(req.user, req.query, {
        typeTimeoutMs: searchTypeTimeoutMs,
        typeRunners: searchTypeRunners,
      });
      return sendSuccess(res, data);
    }),
  };
}
