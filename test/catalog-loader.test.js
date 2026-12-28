import test from 'node:test';
import assert from 'node:assert/strict';
import { createCatalogLoader } from '../lib/catalog-loader.js';

function setup() {
  const requests = [];
  const state = { products: [], notice: 'Loading' };
  const refresh = createCatalogLoader(
    () => new Promise((resolve, reject) => requests.push({ resolve, reject })),
    items => { state.products = items; },
    notice => { state.notice = notice; }
  );
  return { requests, state, refresh };
}

for (const lateFailure of [true, false]) {
  test('ignore late catalog ' + (lateFailure ? 'failure' : 'success'), async () => {
    const { requests, state, refresh } = setup();
    const initial = refresh();
    const afterPayment = refresh();
    requests[1].resolve([{ stock: 1 }]);
    await afterPayment;
    if (lateFailure) requests[0].reject(new Error('offline'));
    else requests[0].resolve([{ stock: 2 }]);
    await initial;
    assert.deepEqual(state.products, [{ stock: 1 }]);
    assert.equal(state.notice, '');
  });
}

test('failed post-payment refresh retains inventory and allows recovery', async () => {
  const { requests, state, refresh } = setup();
  const initial = refresh();
  requests[0].resolve([{ stock: 2 }]);
  await initial;
  const failed = refresh();
  requests[1].reject(new Error('offline'));
  await failed;
  assert.match(state.notice, /unavailable/);
  assert.deepEqual(state.products, [{ stock: 2 }]);
  const retry = refresh();
  requests[2].resolve([{ stock: 1 }]);
  await retry;
  assert.equal(state.notice, '');
  assert.deepEqual(state.products, [{ stock: 1 }]);
});
