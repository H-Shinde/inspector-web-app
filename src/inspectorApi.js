export async function inspectorRequest(path, data, onUploadProgress) {
    const options = { credentials: 'include' };
    if (data) {
        const csrf = await fetch('/api/auth/inspector-csrf/', options).then((response) => response.json());
        const multipart = data instanceof FormData;
        Object.assign(options, { method: 'POST', headers: { 'X-CSRFToken': csrf.csrfToken, ...(!multipart ? { 'Content-Type': 'application/json' } : {}) }, body: multipart ? data : JSON.stringify(data) });
    }
    const response = onUploadProgress && data ? await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open(options.method, path); xhr.withCredentials = true; xhr.timeout = 180000;
        Object.entries(options.headers || {}).forEach(([key, value]) => xhr.setRequestHeader(key, value));
        xhr.upload.onprogress = event => { if (event.lengthComputable) onUploadProgress(Math.round(event.loaded / event.total * 100)); };
        xhr.onload = () => resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, json: async () => JSON.parse(xhr.responseText) });
        xhr.onerror = () => reject(new Error('Connection lost. Please retry the message.'));
        xhr.ontimeout = () => reject(new Error('Upload timed out. Please retry the message.'));
        xhr.onabort = () => reject(new Error('Upload cancelled.'));
        xhr.send(options.body);
    }) : await fetch(path, options);
    const result = await response.json();
    if (!response.ok) {
        const error = new Error(result.error || 'Unable to save changes.');
        error.status = response.status;
        throw error;
    }
    if (path.includes('inspector-login/') || path.includes('inspector-logout/')) window.dispatchEvent(new Event('app-session-changed'));
    return result;
}
const compensationFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const formatCompensation = (amount) => compensationFormat.format(amount ?? 0);

export function inspectorJob(row) {
    const parts = row.inspectionParts?.length ? row.inspectionParts : (row.items || []).map((item, index) => ({
        id: String(item.itemId || `item-${index}`), name: item.name || '', qty: item.qty || '', type: item.type || '', make: item.make || '', model: item.model || '', serial: item.serialNumber || '', condition: item.condition || '', year: item.year || '', mileage: item.hoursMiles || '', comments: item.comments || '', photos: item.photos || [],
    }));
    return { ...row, title: row.businessName, address: row.businessAddress, contactName: row.name, email: row.subjectContactEmail, requestDate: row.date || '',
        status: ({ Complete: 'completed', 'Pending Review': 'pending-review', 'Needs Changes': 'needs-changes', Assigned: 'new', 'In-Progress': 'in-progress', Unassigned: 'new' })[row.status] || 'pending-review', parts };
}
