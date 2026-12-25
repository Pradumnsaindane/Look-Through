import { safeFetchJson } from '../../shared/http/safeFetch';

export type WebResearchResult = {
  ok: boolean;
  sourceUrl: string;
  finalUrl: string | null;
  requestedAt: string;
  status: 'complete' | 'partial' | 'failed';
  markdown: {
    requested: boolean;
    success: boolean;
    data: string | null;
    errorCode: string | null;
    message: string | null;
  };
  metadata: { title: string | null };
  cache: { hit: boolean; ageMs: number | null };
  warnings: string[];
};

export const DEFAULT_RESEARCH_URL = 'https://fireflies.ai/?&utm_source=google&utm_medium=cpc&utm_campaign=T3_Search_Competitors&utm_campaign_id=22446254537&utm_ad_group_id=182335700541&utm_ad_id=774082026204&utm_term=cluely%20ai&utm_match_type=p&utm_network=g&gad_source=1&gad_campaignid=22446254537&gbraid=0AAAAA-Os34rtfQ7J8GnUOv9R1PqYVqQW4&gclid=Cj0KCQiAz9nYBhDbARIsAHKZyotVpAYfi4aF6xsHSFAI8-ii5XMurhRyjndc9uXj7yjjfLgoFqVkra0aAhDmEALw_wcB';

export async function captureWebResearch(url: string): Promise<WebResearchResult> {
  const result = await safeFetchJson<WebResearchResult>('/api/web-research', {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  if (!result.ok || !result.data) {
    throw new Error(result.error?.message || 'The web capture could not be completed.');
  }
  return result.data;
}
