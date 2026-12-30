import { describe, expect, it } from 'vitest';

import {
  applySmartDiffPlanInMemory,
  planAtomicBatchUpdate,
  planSmartDiffUpdate
} from '../../src/domain/reorder-planner.js';

describe('Reorder Planner', () => {
  it('computes zero moves when playlist is already in exact target order', () => {
    const uris = ['spotify:track:a', 'spotify:track:b', 'spotify:track:c'];
    const plan = planSmartDiffUpdate(uris, uris);

    expect(plan.urisToRemove).toEqual([]);
    expect(plan.urisToAdd).toEqual([]);
    expect(plan.moves).toEqual([]);
    expect(plan.estimatedSpotifyWrites).toBe(0);
    expect(applySmartDiffPlanInMemory(uris, plan)).toEqual(uris);
  });

  it('minimizes moves via LIS when prepending new AI tracks and pinning a VIP to top on 250-track playlist', () => {
    const current = Array.from({ length: 250 }, (_, i) => `spotify:track:old${i}`);
    // Suppose 3 old tracks expired, 1 VIP moved to index 0, 2 new AI tracks prepended
    const vipUri = current[150]!;
    const keptOld = current.filter((_, i) => i !== 10 && i !== 20 && i !== 30 && i !== 150);
    const target = [vipUri, 'spotify:track:ai1', 'spotify:track:ai2', ...keptOld];

    const plan = planSmartDiffUpdate(current, target);
    const simulated = applySmartDiffPlanInMemory(current, plan);

    expect(simulated).toEqual(target);
    // Only 3 tracks moved (vipUri, ai1, ai2) — LIS keeps all 246 existing tracks untouched!
    expect(plan.moves.length).toBeLessThanOrEqual(3);
    expect(plan.estimatedSpotifyWrites).toBeLessThanOrEqual(5);
  });

  it('handles duplicate URIs in current playlist cleanly during smart diff', () => {
    const current = [
      'spotify:track:dup',
      'spotify:track:keep1',
      'spotify:track:dup',
      'spotify:track:keep2'
    ];
    const target = ['spotify:track:keep1', 'spotify:track:dup', 'spotify:track:keep2'];

    const plan = planSmartDiffUpdate(current, target);
    const simulated = applySmartDiffPlanInMemory(current, plan);

    expect(simulated).toEqual(target);
  });

  it('plans atomic 100-item batches for full_shuffle mode', () => {
    const target = Array.from({ length: 235 }, (_, i) => `spotify:track:t${i}`);
    const plan = planAtomicBatchUpdate(target);

    expect(plan.firstBatch).toHaveLength(100);
    expect(plan.appendBatches).toHaveLength(2);
    expect(plan.appendBatches[0]).toHaveLength(100);
    expect(plan.appendBatches[1]).toHaveLength(35);
    expect(plan.estimatedSpotifyWrites).toBe(3);
  });
});
