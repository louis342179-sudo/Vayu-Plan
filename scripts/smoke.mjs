import assert from 'node:assert';
import { convertAqiToPm25, getCpcbTier } from '../src/logic/engine.ts';
import { maskPii } from '../src/logic/pii.ts';

console.log('Running VayuPlan smoke test...');

const pm = convertAqiToPm25(300);
assert(pm > 0, 'PM2.5 conversion should be greater than 0');

const tier = getCpcbTier(420);
assert(tier.tier === 'Severe+', 'AQI 420 should be Severe+');

const pii = maskPii('Call +919876543210');
assert(pii.counts.phones === 1, 'Should mask Indian phone number');

console.log('✅ Smoke test passed successfully!');
