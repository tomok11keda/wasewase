import { MOCK_DISCOVER_GATES, MOCK_DISCOVER_SERVICES } from './discover';
import { MOCK_HOME_FEED } from './homeFeed';
import type {
  MockDiscoverGate,
  MockDiscoverService,
  MockFeedPost,
} from './types';

function delay(ms = 180): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Mock repositories used by TanStack Query hooks in Phase 0. */
export async function fetchMockHomeFeed(): Promise<MockFeedPost[]> {
  await delay();
  return MOCK_HOME_FEED;
}

export async function fetchMockDiscover(): Promise<{
  gates: MockDiscoverGate[];
  services: MockDiscoverService[];
}> {
  await delay();
  return {
    gates: MOCK_DISCOVER_GATES,
    services: MOCK_DISCOVER_SERVICES,
  };
}
