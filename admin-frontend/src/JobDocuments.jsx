import { useEffect, useState } from 'react';
import { FiDownload, FiEye } from 'react-icons/fi';
import { jobDocumentsUrl, listJobDocuments } from './jobsApi';

function PdfLinks({ url }) {
    return (
        <div className="job_document_links">
            <a className="job_document_action job_document_action_primary" href={url} target="_blank" rel="noreferrer">
                <FiEye aria-hidden="true" /> View PDF
            </a>
            <a className="job_document_action" href={url} download>
                <FiDownload aria-hidden="true" /> Download PDF
            </a>
        </div>
    );
}

export default function JobDocuments({ jobId }) {
    const [history, setHistory] = useState(null);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        listJobDocuments(jobId, controller.signal)
            .then((result) => { if (!controller.signal.aborted) setHistory(result); })
            .catch((error) => { if (!controller.signal.aborted) setError(error.message || 'Unable to load job documents.'); });
        return () => controller.abort();
    }, [jobId, attempt]);

    if (error) return <div role="alert">{error} <button type="button" className="bid_back_button" onClick={() => {
        setError('');
        setAttempt((value) => value + 1);
    }}>Retry</button></div>;
    if (!history) return <p role="status">Loading documents…</p>;

    const url = jobDocumentsUrl(jobId);
    return (
        <div className="job_section_fields">
            <section className="job_combined_group" aria-label="Engagement agreement">
                <h3>Engagement Agreement</h3>
                {history.hasAgreement ? <PdfLinks url={`${url}agreement/`} /> : <p>No engagement agreement saved.</p>}
            </section>
            <section className="job_combined_group" aria-label="Inspection request history">
                <h3>Inspection Request History</h3>
                {history.documents.length ? (
                    <ul className="job_document_history">
                        {history.documents.map(({ id, createdAt, email }) => (
                            <li key={id}>
                                <h4>Inspection Request</h4>
                                <time dateTime={createdAt}>{new Date(createdAt).toLocaleString()}</time>
                                <PdfLinks url={`${url}${id}/`} />
                                <details>
                                    <summary>View generated email</summary>
                                    <dl><dt>To</dt><dd>{email.to || 'No recipient'}</dd><dt>Subject</dt><dd>{email.subject}</dd></dl>
                                    <div className="job_document_email_body">{email.body}</div>
                                </details>
                            </li>
                        ))}
                    </ul>
                ) : <p>No inspection requests saved.</p>}
            </section>
        </div>
    );
}
