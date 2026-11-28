import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectorJob, inspectorRequest } from './inspectorApi.js';
for (const [server, display] of [['Pending Review', 'pending-review'], ['Needs Changes', 'needs-changes'], ['Complete', 'completed'], ['In-Progress', 'in-progress']]) {
    test(`maps ${server} without losing review feedback or inspection parts`, () => {
        const row = inspectorJob({ status: server, reviewNotes: 'Fix serial', inspectionParts: [{ id: 'part', name: 'Desk' }] });
        assert.equal(row.status, display);
        assert.equal(row.reviewNotes, 'Fix serial');
        assert.equal(row.parts[0].id, 'part');
    });
}


test('preserves the bid item count and maps its request date for the acceptance screen', () => {
    const row = inspectorJob({ status: 'Assigned', date: '2026-11-12', valueDate: '2027-01-01', expectedItemCount: 5 });
    assert.equal(row.requestDate, '2026-11-12');
    assert.equal(row.expectedItemCount, 5);
});


test('reports attachment upload progress and preserves the server response', async () => {
    const originalFetch = globalThis.fetch;
    const originalXHR = globalThis.XMLHttpRequest;
    const progress = [];
    globalThis.fetch = async () => ({ json: async () => ({ csrfToken: 'csrf' }) });
    globalThis.XMLHttpRequest = class {
        upload = {};
        status = 201;
        responseText = '{"id":7}';
        open() {}
        setRequestHeader() {}
        send() {
            this.upload.onprogress({ lengthComputable: true, loaded: 50, total: 100 });
            this.upload.onprogress({ lengthComputable: true, loaded: 100, total: 100 });
            this.onload();
        }
    };
    try {
        const result = await inspectorRequest('/api/inspector/messages/', new FormData(), value => progress.push(value));
        assert.deepEqual(result, { id: 7 });
        assert.deepEqual(progress, [50, 100]);
    } finally { globalThis.fetch = originalFetch; globalThis.XMLHttpRequest = originalXHR; }
});
