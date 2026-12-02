import { apiRequest, apiWrite } from './authApi';
export const listJobs = (signal, history = false) => apiRequest(`/api/jobs/${history ? '?history=1' : ''}`, { signal }).then((data) => data.jobs);
export const getJob = (id, signal) => apiRequest(`/api/jobs/${encodeURIComponent(id)}/`, { signal });
export const createJob = (bidId) => apiWrite('/api/jobs/', { bidId });
export const importJobs = (jobs) => apiWrite('/api/jobs/', { jobs });
export const updateJob = (id, values) => apiWrite(`/api/jobs/${encodeURIComponent(id)}/`, values, { method: 'PATCH' });
export const finishJob = (job) => updateJob(job.id, { status: 'Complete', revision: job.revision });
export const deleteJob = (job) => updateJob(job.id, { status: 'Deleted', revision: job.revision });

export const jobDocumentsUrl = (id) => `/api/jobs/${encodeURIComponent(id)}/documents/`;
export const listJobDocuments = (id, signal) => apiRequest(jobDocumentsUrl(id), { signal });
export function saveJobDocument(id, pdf, email) {
    const data = new FormData();
    data.append('pdf', pdf, 'inspection-request.pdf');
    data.append('email', JSON.stringify(email));
    return apiWrite(jobDocumentsUrl(id), data, { multipart: true });
}
export const updateJobDocumentEmail = (id, documentId, email) =>
    apiWrite(`${jobDocumentsUrl(id)}${documentId}/`, email, { method: 'PATCH' });
