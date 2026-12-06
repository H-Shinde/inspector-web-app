import ClientTypeahead from './ClientTypeahead';
import useBidSettings from './useBidSettings';
import IntendedUseSelect from './IntendedUseSelect';
import BidTypeSelect from './BidTypeSelect';
import { useRecordSeen } from './updates';
import { UpdateBadge } from './updates';
import StateSelect from './StateSelect';
import ValidatedForm from './ValidatedForm';
import { CALCULATION_VALUATION, appraisalTypeLabel } from './appraisalTypes';
import LogoutButton from './LogoutButton';
import { getBidSections } from './bidSections';
import { useEffect, useRef, useState } from 'react';
import { reportChoices, reportSelection, reportFields } from './appraisalTypes';
import { tierPricingVersions, tierSubtotals } from './tierRates';
import { newBidPricingVersion } from './newBidPricing';
import { calculateTotalBid } from './bidFields';
import { getBid, updateBid, decideBid, readBidAgreement, listClients } from './bidsApi';
import { createJob } from './jobsApi';
import { downloadAgreement, generateEngagementAgreement } from './engagementAgreement';
import './Jobspage.css';
import './AddBidpage.css';
import { businessValuationEmail, machineryEquipmentEmail, bidEmailLink } from './bidEmail';
import { BUSINESS_VALUATION, MACHINERY_EQUIPMENT } from './engagementAgreement';
import navLogo from './bison_logo_nav.png';

const totalForBid = (values) => {
    const fields = new Set(getBidSections(values.appraisalType, values.reportFormat).flatMap(([, sectionFields]) => sectionFields.map(([field]) => field)));
    return calculateTotalBid({ ...Object.fromEntries(Object.entries(values).filter(([field]) => fields.has(field))), calculationRules: values.calculationRules, calculationVersion: values.calculationVersion, tier: values.tier, tierRates: values.tierRates });
};

function Bidspage({ onChange }) {
    const { data: settings } = useBidSettings();
    const [emailDraft, setEmailDraft] = useState(null);
    const [emailAgreement, setEmailAgreement] = useState(null);
    const [generatingEmailPdf, setGeneratingEmailPdf] = useState(false);
    const [emailPdfError, setEmailPdfError] = useState('');
    const emailGeneration = useRef(0);
    const autoEmailOpened = useRef(false);
    const emailDialog = useRef(null);
    useEffect(() => () => { emailGeneration.current += 1; }, []);
    useEffect(() => () => { if (emailAgreement?.url) URL.revokeObjectURL(emailAgreement.url); }, [emailAgreement]);
    useEffect(() => { if (emailDraft && !emailDialog.current.open) emailDialog.current.showModal(); }, [emailDraft]);
    const closeEmail = () => { emailGeneration.current += 1; emailDialog.current.close(); setEmailDraft(null); setEmailAgreement(null); setGeneratingEmailPdf(false); };
    const [activeSection, setActiveSection] = useState('Client Information');
    const [menuOpen, setMenuOpen] = useState(false);
    const [editDraft, setEditDraft] = useState(null);
    const [clients, setClients] = useState(null);
    const needsCompanies = !!editDraft && activeSection === 'Appraisal Details';
    useEffect(() => {
        if (!needsCompanies || clients) return;
        const controller = new AbortController();
        listClients(controller.signal)
            .then((rows) => { if (!controller.signal.aborted) setClients(rows); })
            .catch(() => { if (!controller.signal.aborted) setClients([]); });
        return () => controller.abort();
    }, [needsCompanies, clients]);
    const [notice, setNotice] = useState('');
    const [downloadingAgreement, setDownloadingAgreement] = useState(false);
    const downloadSavedAgreement = async () => {
        setNotice('');
        setDownloadingAgreement(true);
        try {
            const blob = await readBidAgreement(bid.id);
            if (!blob) throw new Error('Missing agreement');
            downloadAgreement(blob, bid.engagementAgreement);
        } catch {
            setNotice('Unable to download the saved agreement. Please try again.');
        } finally { setDownloadingAgreement(false); }
    };
    const [bid, setBid] = useState(null);
    useRecordSeen('bid', bid?.id);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [busy, setBusy] = useState(false);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        const controller = new AbortController();
        const id = new URLSearchParams(window.location.search).get('bidId');
        if (!id) { setLoading(false); return () => controller.abort(); }
        setLoading(true); setLoadError('');
        getBid(id, controller.signal).then((record) => {
            if (!controller.signal.aborted) { setBid(record); }
        }).catch((error) => { if (!controller.signal.aborted) setLoadError(error.message); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [attempt]);
    const saveEdits = async (event) => {
        event.preventDefault();
        if (!editDraft?.name?.trim() || busy) return;
        setBusy(true); setNotice('');
        try {
            const updated = await updateBid(bid.id, { ...editDraft, name: editDraft.name.trim() });
            setBid(updated); setEditDraft(null); onChange?.(updated);
            setNotice('Bid information has been saved.');
        } catch (error) { setNotice(error.message); }
        finally { setBusy(false); }
    };
    const canGenerateEmail = bid && [BUSINESS_VALUATION, CALCULATION_VALUATION, MACHINERY_EQUIPMENT].includes(bid.appraisalType);
    const generateEmailPdf = async (values) => {
        const generation = ++emailGeneration.current;
        setGeneratingEmailPdf(true);
        setEmailPdfError('');
        try {
            const blob = await generateEngagementAgreement(values);
            if (generation !== emailGeneration.current) return;
            setEmailAgreement({ blob, url: URL.createObjectURL(blob), filename: `${values.referenceNumber}-engagement-agreement.pdf` });
        } catch {
            if (generation === emailGeneration.current) setEmailPdfError('Unable to generate the agreement. Please try again.');
        } finally {
            if (generation === emailGeneration.current) setGeneratingEmailPdf(false);
        }
    };
    const emailValues = () => bid;
    const generateEmail = () => {
        if (!canGenerateEmail || editDraft) return;
        const values = emailValues();
        setEmailAgreement(null);
        setEmailDraft((bid.appraisalType === MACHINERY_EQUIPMENT ? machineryEquipmentEmail : businessValuationEmail)(values));
        generateEmailPdf(values);
    };
    useEffect(() => {
        if (canGenerateEmail && !autoEmailOpened.current && new URLSearchParams(window.location.search).get('action') === 'generate-email') {
            autoEmailOpened.current = true;
            generateEmail();
        }
    }, [bid]);
    const updateStatus = async (status) => {
        if (!bid || busy) return;
        setBusy(true); setNotice('');
        try {
            const updated = await decideBid(bid.id, status);
            setBid(updated); onChange?.(updated);
            if (status === 'Accepted') {
                const acceptedJob = updated.jobId ? { id: updated.jobId } : await createJob(updated.id);
                window.location.href = `/Jobspage?jobId=${encodeURIComponent(acceptedJob.id)}`;
            } else { window.location.href = '/History'; }
        } catch (error) { setNotice(error.message); }
        finally { setBusy(false); }
    };
    const sections = getBidSections((editDraft || bid)?.appraisalType, (editDraft || bid)?.reportFormat);
    const fields = sections.find(([title]) => title === activeSection)?.[1] || [];
    const changeReport = (choice) => {
        const report = reportFields(choice);
        const routingChanged = report.appraisalType !== bid.appraisalType || report.reportFormat !== bid.reportFormat;
        const version = bid.calculationVersion;
        const canChangePricing = tierPricingVersions.includes(version) || ['flat-v1', 'rates-v1'].includes(version);
        setEditDraft({
            ...editDraft,
            ...report,
            calculationVersion: routingChanged && canChangePricing ? newBidPricingVersion(report) : version,
            tierRates: bid.tierRates || settings?.tierRates,
        });
    };
    const changeField = (field, value) => {
        if (!bid) return;
        setNotice('');
        setEditDraft((previous) => {
            const current = previous || bid;
            return {
                ...current,
                [field]: value,
                ...(field === 'clientCompany' && current.intendedUser === (current.clientCompany ?? '') ? { intendedUser: value } : {}),
                ...(field === 'appraisalType' ? { reportFormat: '' } : {}),
            };
        });
    };
    const displayValue = (field) => {
        const value = field === 'totalBid' ? bid?.totalBid : bid?.[field];
        if (['rush', 'pdfOnly', 'fmvContinuedUse', 'fairMarketValueRemoved', 'orderlyLiquidationValue', 'forcedLiquidationValue'].includes(field)) {
            return value === true || value === 'true' || (Number.isFinite(Number(value)) && Number(value) > 0) ? 'Yes' : 'No';
        }
        if (value === undefined || value === null || value === '') return 'Not provided';
        if (field === 'appraisalType') return appraisalTypeLabel(value);
        return typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value);
    };

    return (
        <div className="frame_home bid_details_page job_details_page bid_information_page">
        <div className="nav_bar">
            <img className="bison_logo_nav" src={navLogo} alt="Bison" />
            <div className="nav_links">
                <div className="bids_box_selected"><a className="nav_bar_text" href="/Homepage" style={{ textDecoration: 'none' }}>Bids <UpdateBadge kind="work" /></a></div>
                {['History', 'Inspector', 'Clients', 'Reports', 'Messaging'].map((page) => <div key={page}><a className="nav_bar_text" href={`/${page}`} style={{ textDecoration: 'none' }}>{page}</a></div>)}
            </div>
            <button type="button" className="burger_icon_position" aria-label="Account menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
                <div className="burger_icon_frame"><div className="top_bun" /><div className="patty" /><div className="bottom_bun" /></div>
            </button>
            {menuOpen && <div className="hamburger_dropdown"><a className="dropdown_link" href="/Settings">Settings</a><LogoutButton /></div>}
        </div>
        <header className="bid_page_header">
            <div className="bid_details_toolbar">
                <button type="button" className="bid_back_button" onClick={() => { window.location.href = '/Homepage'; }}><span className="bid_back_icon" aria-hidden="true">←</span> Back</button>
                <h1 className="bidspage_header">Bid Information</h1>
                {canGenerateEmail && <button type="button" className="bid_add_button" disabled={!!editDraft || busy} onClick={generateEmail}>Generate Email</button>}
            </div>
        </header>
        {loading && <p role="status" className="bid_load_message">Loading bid…</p>}
        {loadError && <p role="alert" className="bid_load_message">{loadError} <button type="button" className="bid_back_button" onClick={() => setAttempt((value) => value + 1)}>Retry</button></p>}
        <div className="job_details_layout" aria-busy={loading}>
            <aside className="job_sidebar" aria-label="Bid sections">
                {[...sections.map(([title]) => title), 'Documents'].map((section) => <button type="button" key={section}
                    className={activeSection === section ? 'active' : ''} aria-current={activeSection === section ? 'page' : undefined}
                    onClick={() => setActiveSection(section)}>{section}</button>)}
            </aside>
            <section className="job_details_content bid_information_content" aria-label={activeSection}>
                {activeSection === 'Documents' ? <div className="bid_documents">
                    <h2>Documents</h2>
                    {notice && <p role="status" className="job_empty">{notice}</p>}
                    {bid?.engagementAgreement ? <div className="bid_document_row">
                        <div><h3>Engagement Agreement</h3><p>{bid.engagementAgreement}</p></div>
                        <button type="button" className="bid_back_button" disabled={downloadingAgreement} onClick={downloadSavedAgreement}>{downloadingAgreement ? 'Loading agreement…' : 'Download PDF'}</button>
                    </div> : <p className="job_empty">No downloadable PDF is associated with this bid.</p>}
                </div> : <>

                {bid?.status === 'Pending' && <div className="bid_inline_controls">{editDraft ? <><span>Editing bid information</span><button type="button" className="bid_back_button" onClick={() => { setEditDraft(null); setNotice(''); }}>Cancel</button><button type="submit" form="bid-inline-edit" className="bid_back_button" disabled={!editDraft.name?.trim() || busy}>Save Changes</button></> : <button type="button" className="bid_back_button" onClick={() => { setEditDraft({ ...bid, intendedUser: bid.intendedUser || bid.clientCompany || '' }); setNotice(''); }}>Edit</button>}</div>}
        <main className="fieldsframe" aria-label="Bid details">
            {notice && <p className="bid_creation_message" role="status">{notice}</p>}
            {!bid && <p className="bid_details_empty">Select a bid from the bids homepage to view its information.</p>}
            <ValidatedForm id="bid-inline-edit" className="bid_inline_form" onSubmit={saveEdits}>
            {fields.filter(([field]) => field !== 'reportFormat').map(([field, label, inputType = 'text']) => (
                <div className="bid_detail_field" key={field}>
                    <label htmlFor={`view-${field}`}>{label}</label>
                    {['state', 'clientState'].includes(field) ? <StateSelect id={`view-${field}`} disabled={!editDraft || busy} value={(editDraft || bid)?.[field]} onChange={(event) => changeField(field, event.target.value)} /> : field === 'intendedUse' && editDraft ? (
                        <IntendedUseSelect id="view-intendedUse" disabled={busy} options={settings?.intendedUses} value={editDraft[field]}
                            onChange={(event) => changeField(field, event.target.value)} />
                    ) : field === 'intendedUser' && editDraft ? (
                        <ClientTypeahead id="view-intendedUser" clients={clients ?? []} loading={!clients} disabled={busy} company value={editDraft[field]}
                            onChange={(value) => changeField(field, value)} />
                    ) : editDraft && ['propertyType', 'valueType'].includes(field) ? (
                        <BidTypeSelect field={field} id={`view-${field}`} disabled={busy} value={editDraft[field]}
                            onChange={(event) => changeField(field, event.target.value)} />
                    ) : inputType === 'tier' ? <select id={`view-${field}`} disabled={!editDraft || busy} value={(editDraft || bid)?.[field] || (editDraft || bid)?.tier || 1} onChange={(event) => changeField(field, event.target.value)}>{[1,2,3,4,5].map((tier) => <option key={tier} value={tier}>Tier {tier}</option>)}</select>
                    : inputType === 'appraisalType' ? <select id={`view-${field}`} disabled={!editDraft || busy} value={reportSelection(editDraft || bid)} onChange={(event) => changeReport(event.target.value)}>
                        <option value="">Select appraisal type</option>
                        {(editDraft || bid)?.appraisalType && ![BUSINESS_VALUATION, CALCULATION_VALUATION, MACHINERY_EQUIPMENT].includes((editDraft || bid).appraisalType) && <option>{(editDraft || bid).appraisalType}</option>}
                        {reportChoices.map((choice) => <option key={choice}>{choice}</option>)}
                    </select> : editDraft && field === 'reportFormat' && editDraft.appraisalType === 'Machinery & Equipment (M&E)' ? <select id={`view-${field}`} value={editDraft[field] ?? ''} onChange={(event) => changeField(field, event.target.value)}>
                        <option value="">Select report format</option><option>Onsite</option><option>Desktop</option>
                    </select> : editDraft && inputType === 'checkbox' ? <input id={`view-${field}`} type="checkbox" checked={['fmvContinuedUse', 'fairMarketValueRemoved', 'orderlyLiquidationValue', 'forcedLiquidationValue'].includes(field) ? Number(editDraft[field]) !== 0 : !!editDraft[field]} onChange={(event) => changeField(field, event.target.checked)} />
                        : <input id={`view-${field}`} type={editDraft && !['status', 'total', 'subtotal', 'appraisalType'].includes(inputType) ? inputType : 'text'} readOnly={!editDraft || ['status', 'referenceNumber', 'totalBid', 'total', 'totalAppraisal'].includes(field) || (tierPricingVersions.includes(editDraft?.calculationVersion) && (['appraisalRate', 'inspectionRate', 'nonAppraisedInspectionRate'].includes(field) || (editDraft.reportFormat === 'Desktop' && field === 'nonAppraisalRate')))} required={!!editDraft && field === 'businessName'}
                            min={inputType === 'number' ? 0 : undefined}
                            step={inputType === 'number' ? (['completionDays', 'additionalLocations'].includes(field) ? 1 : 0.01) : undefined}

                            value={editDraft ? field === 'totalBid' ? totalForBid(editDraft) : tierPricingVersions.includes(editDraft.calculationVersion) && (['total', 'totalAppraisal', 'inspectionRate', 'nonAppraisedInspectionRate', 'appraisalRate'].includes(field) || (editDraft.reportFormat === 'Desktop' && field === 'nonAppraisalRate')) ? tierSubtotals(editDraft)[field].toFixed(2) : editDraft[field] ?? '' : displayValue(field)}
                            onChange={(event) => changeField(field, event.target.value)} />}

                </div>
            ))}
            </ValidatedForm>
            <div className="bid_decision_actions">
                <span role="status">{bid ? `Status: ${bid.status}` : 'Select a bid to accept or decline.'}</span>
                <button type="button" className="bid_decline_button" disabled={!!editDraft || busy || !bid || bid.status !== 'Pending'} onClick={() => updateStatus('Declined')}>Decline</button>
                <button type="button" className="bid_accept_button" disabled={!!editDraft || busy || !bid || bid.status !== 'Pending'} onClick={() => updateStatus('Accepted')}>Accept</button>
            </div>
        </main>
                </>}
            </section>
        </div>
        <dialog ref={emailDialog} className="popup confirm_popup agreement_dialog" aria-labelledby="bid-email-title"
            onCancel={(event) => { event.preventDefault(); closeEmail(); }}
            onClick={(event) => { if (event.target === event.currentTarget) closeEmail(); }}>
            {emailDraft && <>
                <div className="confirm_body">
                    <div className="agreement_dialog_heading"><h2 id="bid-email-title">Bid Email &amp; Agreement</h2><button type="button" className="bid_form_close" aria-label="Close email" onClick={closeEmail}>×</button></div>
                    <p>Download the filled engagement agreement below.</p>
                    <p>Signatures and details not provided in the form will remain blank for completion.</p>
                    <ValidatedForm id="bid-details-email" className="bid_email_preview" onSubmit={(event) => { event.preventDefault(); window.location.href = bidEmailLink(emailDraft); }}>
                        <h3>Email to client</h3>
                        <label htmlFor="bid-email-to">To</label><input id="bid-email-to" type="email" required value={emailDraft.to} onChange={(event) => setEmailDraft({ ...emailDraft, to: event.target.value })} />
                        <label htmlFor="bid-email-subject">Subject</label><input id="bid-email-subject" required value={emailDraft.subject} onChange={(event) => setEmailDraft({ ...emailDraft, subject: event.target.value })} />
                        <label htmlFor="bid-email-body">Message</label><textarea id="bid-email-body" required rows={12} value={emailDraft.body} onChange={(event) => setEmailDraft({ ...emailDraft, body: event.target.value })} />
                        <p>Review the message and fill any bracketed details. Open it in your email app to send. Download and attach the engagement agreement there.</p>
                    </ValidatedForm>
                    {generatingEmailPdf && <p role="status">Creating engagement agreement…</p>}
                    {emailPdfError && <p role="alert" className="add_bid_error">{emailPdfError}</p>}
                    {emailAgreement && <iframe title="Engagement agreement PDF preview" src={emailAgreement.url} className="agreement_pdf_preview" />}
                </div>
                <div className="actions">
                    <button type="button" className="bid_form_cancel" onClick={closeEmail}>Close</button>
                    {emailPdfError && <button type="button" className="bid_form_cancel" onClick={() => generateEmailPdf(emailValues())}>Retry PDF</button>}
                    <button type="button" className="bid_accept_button" disabled={!emailAgreement || generatingEmailPdf} onClick={() => {
                        try { downloadAgreement(emailAgreement.blob, emailAgreement.filename); }
                        catch { setEmailPdfError('Unable to download the agreement. Please try again.'); }
                    }}>Download Agreement PDF</button>
                    <button type="submit" form="bid-details-email" className="bid_accept_button">Open Email to Client</button>
                </div>
            </>}
        </dialog>
        <div className="bid_page_footer" />
        </div>
    );
}

export default Bidspage;
