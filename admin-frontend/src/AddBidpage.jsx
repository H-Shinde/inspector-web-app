import IntendedUseSelect from './IntendedUseSelect';
import BidTypeSelect from './BidTypeSelect';
import { UpdateBadge } from './updates';
import StateTypeahead from './StateTypeahead';
import { assetPercentageFields, calculationTerms, settingAmount } from './bidCalculation';
import ClientTypeahead from './ClientTypeahead';
import { usesNewBidTiers, newBidSubtotals } from './newBidPricing';
import { reportChoices, reportSelection, reportFields } from './appraisalTypes';
import useBidSettings from './useBidSettings';
import ValidatedForm from './ValidatedForm';
import { CALCULATION_VALUATION, appraisalTypeLabel } from './appraisalTypes';
import LogoutButton from './LogoutButton';
import { createServerBid, listClients, clientToBidFields, uploadBidAgreement } from './bidsApi';
import { bidSections as sections, getNewBidSections } from './bidSections';
import { useEffect, useRef, useState } from 'react';
import { calculateTotalBid } from './bidFields';
import { BUSINESS_VALUATION, MACHINERY_EQUIPMENT, downloadAgreement, generateEngagementAgreement } from './engagementAgreement';
import './AddBidpage.css';
import { businessValuationEmail, machineryEquipmentEmail, bidEmailLink, referencePlaceholder } from './bidEmail';
import navLogo from './bison_logo_nav.png';

function calculateValueDate(requestDate, completionDays) {
    const days = Number(completionDays);
    if (!requestDate || completionDays === '' || !Number.isSafeInteger(days) || days < 0) return '';

    const date = new Date(`${requestDate}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return '';
    if (days === 0) return requestDate;

    // Start weekend requests from Friday so the first business day counted is Monday.
    const weekday = date.getUTCDay();
    if (weekday === 0 || weekday === 6) date.setUTCDate(date.getUTCDate() - (weekday === 0 ? 2 : 1));
    const remainingDays = days % 5;
    const weekendDays = date.getUTCDay() + remainingDays > 5 ? 2 : 0;
    date.setUTCDate(date.getUTCDate() + Math.floor(days / 5) * 7 + remainingDays + weekendDays);
    return date.getUTCFullYear() <= 9999 ? date.toISOString().slice(0, 10) : '';
}

function AddBidpage({ navigate }) {
    const calculationSettings = useBidSettings();
    const [clients, setClients] = useState([]);
    const [clientsLoading, setClientsLoading] = useState(true);
    const [clientsError, setClientsError] = useState('');
    const [clientAttempt, setClientAttempt] = useState(0);
    const [createdBid, setCreatedBid] = useState(null);
    const savedBid = useRef(null);
    useEffect(() => {
        const controller = new AbortController();
        setClientsLoading(true); setClientsError('');
        listClients(controller.signal).then((rows) => { if (!controller.signal.aborted) setClients(rows); })
            .catch((error) => { if (!controller.signal.aborted) setClientsError(error.message); })
            .finally(() => { if (!controller.signal.aborted) setClientsLoading(false); });
        return () => controller.abort();
    }, [clientAttempt]);
    const [menuOpen, setMenuOpen] = useState(false);
    const [draft, setDraft] = useState(() => {
        const today = new Date();
        const requestDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
        const completionDays = '5';
        return {
            ...Object.fromEntries(sections.flatMap(([, fields]) => fields.map(([field, , type]) => [field, field === 'status' ? 'Pending' : type === 'checkbox' ? false : '']))),
            completionDays,
            intendedUser: null,
            bidAmount: '',
            additionalCharges: '',
            nonAppraisalRate: '0.00',
            inspectionTier: '1', appraisalTier: '1',
            date: requestDate,
            valueDate: calculateValueDate(requestDate, completionDays),
        };
    });
    const [error, setError] = useState('');
    const confirmDialog = useRef(null);
    const creating = useRef(false);
    const [generating, setGenerating] = useState(false);
    const [completedAgreement, setCompletedAgreement] = useState(null);
    const [previewUrl, setPreviewUrl] = useState('');
    const [previewFilename, setPreviewFilename] = useState('');
    const [previewing, setPreviewing] = useState(false);
    const previewRequest = useRef(0);
    useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
    const [emailDraft, setEmailDraft] = useState(null);
    const [agreementError, setAgreementError] = useState('');
    const isMachinery = draft.appraisalType === MACHINERY_EQUIPMENT;
    const usesTiers = usesNewBidTiers(draft);
    const appliedRateType = useRef(null);
    useEffect(() => {
        if (!calculationSettings.data || !draft.appraisalType || isMachinery || appliedRateType.current === draft.appraisalType) return;
        const key = draft.appraisalType === 'Calculation Valuation' ? 'cvRate' : 'bvRate';
        const amount = calculationSettings.data.valuationRates?.[key] || '0.00';
        setDraft(previous => ({ ...previous, bidAmount: amount }));
        appliedRateType.current = draft.appraisalType;
    }, [draft.appraisalType, calculationSettings.data, isMachinery]);
    const visibleSections = getNewBidSections(draft.appraisalType, draft.reportFormat)
        .map(([title, fields]) => [title, fields.filter(([field]) => field !== 'tier' || usesTiers)])
        .filter(([title]) => !(isMachinery && draft.reportFormat === 'Desktop' && title === 'Inspection Fees'))
        .map(([title, fields]) => [title,
        title === 'Appraisal Details' ? fields.filter(([field]) => field !== 'rush')
            : title === 'Inspection Fees' && isMachinery && draft.reportFormat === 'Desktop' ? fields.filter(([field]) => field !== 'totalInspectedItems')
            : title === 'Pricing' ? fields.flatMap((entry) => entry[0] === 'rushDiscount' ? [['rush', 'Rush', 'checkbox'], entry] : [entry])
                : fields,
    ]);
    const contactFieldOrder = {
        'Client Information': ['clientCompany', 'clientName', 'clientPhone', 'clientEmail', 'clientStreetAddress', 'clientCity', 'clientState', 'clientZipCode'],
        Business: ['businessName', 'propertyType', 'businessAddress', 'city', 'state', 'zipCode', 'name', 'subjectContactPhone', 'subjectContactEmail'],
    };
    const orderedSections = visibleSections.map(([title, fields]) => [title, contactFieldOrder[title]
        ? [...fields].sort((a, b) => contactFieldOrder[title].indexOf(a[0]) - contactFieldOrder[title].indexOf(b[0])) : fields]);
    const visibleFields = new Set(visibleSections.flatMap(([, fields]) => fields.map(([field]) => field)));
    const intendedUser = draft.intendedUser ?? draft.clientCompany;
    const submissionDraft = {
        ...Object.fromEntries(Object.entries(draft).filter(([field]) => field !== 'tier' && visibleFields.has(field))),
        ...(visibleFields.has('intendedUser') ? { intendedUser } : {}),
        calculationVersion: usesTiers ? (draft.reportFormat === 'Desktop' ? 'desktop-tiers-v1' : 'tiers-v1') : 'flat-v1',
        calculationRules: calculationSettings.data?.rules,
        ...(usesTiers ? { tierRates: calculationSettings.data?.tierRates, tier: draft.tier || '1' } : {}),
    };
    const subtotals = newBidSubtotals(submissionDraft);
    const totalBid = calculateTotalBid(submissionDraft);
    // Rush surcharge and PDF discount default to the amounts in the saved settings while their box is checked.
    const rules = calculationSettings.data?.rules;
    const feeDefault = (values, field) => rules ? settingAmount({ calculationRules: rules, appraisalType: values.appraisalType }, field) : '';
    const consolidationFee = feeDefault(draft, 'consolidationFee');
    const assetPercentages = Object.fromEntries(calculationTerms(submissionDraft)
        .filter((term) => term.mode === 'percentage' && assetPercentageFields.includes(term.field))
        .map((term) => [term.field, `+${term.multiplier}%`]));
    const withFeeDefaults = (values) => ({ ...values, discount: values.pdfOnly ? feeDefault(values, 'discount') : '', rushFee: values.rush ? feeDefault(values, 'rushDiscount') : '' });
    const standardPdfDiscount = Number(feeDefault(draft, 'discount') || 100);
    const referenceNumber = createdBid?.referenceNumber || 'Assigned when bid is created';
    const selectClient = (id) => {
        setError('');
        const client = clients.find((entry) => String(entry.id) === id);
        if (client) setDraft((previous) => ({ ...previous, ...clientToBidFields(client) }));
    };
    const handleAdd = async (event) => {
        event.preventDefault();
        if (calculationSettings.loading || calculationSettings.error) { setError('Load bid calculation settings before creating a bid.'); return; }
        if (!Number.isFinite(Number(totalBid)) || Number(totalBid) <= 0) {
            setError('Calculated bid total must be greater than zero.');
            return;
        }
        if (!draft.name.trim() || !draft.businessName.trim()) {
            setError('Enter a business name and contact name.');
            return;
        }
        if ([BUSINESS_VALUATION, CALCULATION_VALUATION].includes(draft.appraisalType) || isMachinery) {
            setAgreementError('');
            setPreviewUrl('');
            setEmailDraft((isMachinery ? machineryEquipmentEmail : businessValuationEmail)(submissionDraft));
            confirmDialog.current.showModal();
            await previewAgreement();
            return;
        }
        setError('Choose an appraisal type before creating the bid.');
    };

    const closeConfirmation = () => {
        if (generating) return;
        if (savedBid.current) {
            window.location.href = `/Bidspage?bidId=${savedBid.current.id}`;
            return;
        }
        previewRequest.current += 1;
        setPreviewing(false);
        setPreviewUrl('');
        confirmDialog.current.close();
    };

    const previewAgreement = async () => {
        if (previewing || generating) return;
        const request = ++previewRequest.current;
        setPreviewing(true);
        setAgreementError('');
        try {
            const values = {
                ...Object.fromEntries(Object.entries(submissionDraft).map(([field, value]) => [field, typeof value === 'string' ? value.trim() : value])),
                referenceNumber: createdBid?.referenceNumber || '',
                date: submissionDraft.date || new Date().toLocaleDateString('en-US'),
            };
            const blob = await generateEngagementAgreement(values);
            if (request !== previewRequest.current) return;
            setPreviewUrl(URL.createObjectURL(blob));
            setPreviewFilename(values.referenceNumber ? `${values.referenceNumber}-engagement-agreement.pdf` : 'engagement-agreement-preview.pdf');
        } catch {
            if (request === previewRequest.current) setAgreementError('Unable to preview the agreement. Please try again.');
        } finally { if (request === previewRequest.current) setPreviewing(false); }
    };

    const confirmAgreement = async () => {
        if (creating.current) return;
        creating.current = true;
        setGenerating(true);
        setAgreementError('');
        try {
            const bid = savedBid.current || await createServerBid(submissionDraft);
            savedBid.current = bid; setCreatedBid(bid);
            const makeEmail = isMachinery ? machineryEquipmentEmail : businessValuationEmail;
            const original = makeEmail(submissionDraft);
            const generated = makeEmail(bid);
            setEmailDraft((current) => Object.fromEntries(Object.keys(generated).map((key) => [key,
                !current || current[key] === original[key] ? generated[key] : current[key].replaceAll(referencePlaceholder, bid.referenceNumber),
            ])));
            const blob = await generateEngagementAgreement(bid);
            setPreviewUrl(URL.createObjectURL(blob));
            setPreviewFilename(`${bid.referenceNumber}-engagement-agreement.pdf`);
            const updated = await uploadBidAgreement(bid, blob);
            savedBid.current = updated; setCreatedBid(updated);
            const filename = `${bid.referenceNumber}-engagement-agreement.pdf`;
            setCompletedAgreement({ blob, filename });
        } catch (error) {
            setAgreementError(savedBid.current ? 'Your bid was saved. Retry to generate and upload its agreement; this will not create another bid.' : error.message);

        } finally {
            creating.current = false;
            setGenerating(false);
        }
    };

    const openClientEmail = (event) => {
        event.preventDefault();
        if (!completedAgreement || !emailDraft) return;
        window.location.href = bidEmailLink(emailDraft);
    };

    const downloadCompletedAgreement = () => {
        try { downloadAgreement(completedAgreement.blob, completedAgreement.filename); }
        catch { setAgreementError('Unable to download the agreement. Please try again.'); }
    };

    return (
        <div className="frame_home bid_details_page add_bid_page">
        <dialog ref={confirmDialog} className="popup confirm_popup agreement_dialog" aria-labelledby="agreement-confirm-title" onCancel={(event) => {
            event.preventDefault();
            closeConfirmation();
        }}>
            <div className="confirm_body">
                <div className="agreement_dialog_heading">
                <h2 id="agreement-confirm-title">{completedAgreement ? 'Bid and agreement created' : `Confirm ${appraisalTypeLabel(draft.appraisalType)} bid?`}</h2>
                <button type="button" className="bid_form_close" aria-label="Close popup" disabled={generating} onClick={closeConfirmation}>×</button>
                </div>
                {completedAgreement ? <p>Your bid is Pending. Download the filled engagement agreement below.</p> : <p>Create this bid and fill the Bison Valuation engagement agreement with its business, contact, report, pricing, and reference details?</p>}
                <p>Signatures and details not provided in the form will remain blank for completion.</p>
                {!isMachinery && draft.pdfOnly && Number(draft.discount) !== standardPdfDiscount && <p>The standard PDF-only discount is {`$${standardPdfDiscount.toFixed(2)}`}. Your entered discount is {`$${Number(draft.discount || 0).toFixed(2)}`}; review this before confirming.</p>}
                {emailDraft && <ValidatedForm id="bv-client-email" className="bid_email_preview" onSubmit={openClientEmail}>
                    <h3>Email to client</h3>
                    <label htmlFor="bid-email-to">To</label>
                    <input id="bid-email-to" type="email" required value={emailDraft.to} disabled={generating} onChange={(event) => setEmailDraft({ ...emailDraft, to: event.target.value })} />
                    <label htmlFor="bid-email-subject">Subject</label>
                    <input id="bid-email-subject" required value={emailDraft.subject} disabled={generating} onChange={(event) => setEmailDraft({ ...emailDraft, subject: event.target.value })} />
                    <label htmlFor="bid-email-body">Message</label>
                    <textarea id="bid-email-body" required rows={12} value={emailDraft.body} disabled={generating} onChange={(event) => setEmailDraft({ ...emailDraft, body: event.target.value })} />
                    <p>Review the message and fill any bracketed details. After creating the bid, open it in your email app to send. Download and attach the engagement agreement there.</p>
                </ValidatedForm>}
                {previewUrl && <div>
                    <iframe title="Engagement agreement PDF preview" src={previewUrl} className="agreement_pdf_preview" />
                    <a className="bid_back_button agreement_preview_download" href={previewUrl} download={previewFilename}>Download Preview PDF</a>
                </div>}
                {agreementError && <p role="alert" className="add_bid_error">{agreementError}</p>}
                {previewing && <p role="status">Preparing PDF preview…</p>}
                {generating && <p role="status">Creating engagement agreement…</p>}
            </div>
            <div className="actions">
                {completedAgreement ? <><button type="button" className="bid_form_cancel" onClick={() => { window.location.href = '/Homepage'; }}>View Bids</button><button type="button" className="bid_accept_button" onClick={downloadCompletedAgreement}>Download Agreement PDF</button>{emailDraft && <button type="submit" form="bv-client-email" className="bid_accept_button">Open Email to Client</button>}</> : <><button type="button" className="bid_form_cancel" disabled={generating} onClick={closeConfirmation}>{createdBid ? 'View Saved Bid' : 'Cancel'}</button><button type="button" className="bid_accept_button" disabled={generating || previewing} onClick={confirmAgreement}>{generating ? 'Saving…' : createdBid ? 'Retry Agreement' : 'Confirm & Create'}</button><button type="button" className="bid_form_cancel" disabled={generating || previewing} onClick={previewAgreement}>{previewing ? 'Preparing PDF…' : 'View PDF'}</button></>}
            </div>
        </dialog>
        <div className = 'nav_bar'>
            <img
                className="bison_logo_nav" src={navLogo} alt="Bison"

            />
            <div className='nav_links'>
                <div className='bids_box_selected'>
                  <p className='nav_bar_text'>Bids</p>
                </div>
                <div className='history_box'>
                  <a className='nav_bar_text' href='/History' style={{ textDecoration: 'none' }}>History</a>
                </div>
                <div className='inspector_box'>
                  <a className='nav_bar_text' href='/Inspector' style={{ textDecoration: 'none' }}>Inspector <UpdateBadge kind="inspector" /></a>
                </div>
                <div className='clients_box'>
                  <a className='nav_bar_text' href='/Clients' style={{ textDecoration: 'none' }}>Clients <UpdateBadge kind="client" /></a>
                </div>
                <div className='reports_box'>
                  <a className='nav_bar_text' href='/Reports' style={{ textDecoration: 'none' }}>Reports</a>
                </div>
                <div className='messaging'>
                  <a className='nav_bar_text' href='/Messaging' style={{ textDecoration: 'none' }}>Messaging <UpdateBadge kind="message" /></a>
                </div>
            </div>
            <button type="button" className='burger_icon_position' aria-label="Account menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
                <div className = 'burger_icon_frame'>
                    <div className = 'top_bun'></div>
                    <div className = 'patty'></div>
                    <div className = 'bottom_bun'></div>
                </div>
            </button>
            {menuOpen && (
                <div className="hamburger_dropdown">
                    <a className="dropdown_link" href="/Settings" onClick={(event) => {
                        if (!navigate || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                        event.preventDefault();
                        navigate('/Settings');
                    }}>Settings</a>
                    <LogoutButton />
                </div>
            )}
        </div>
        <header className="bid_page_header">
            <div className="bid_details_toolbar">
                <button type="button" className="bid_back_button" onClick={() => {
                    window.location.href = new URLSearchParams(window.location.search).get('from') === 'Bidspage' ? '/Bidspage' : '/Homepage';
                }}><span className="bid_back_icon" aria-hidden="true">←</span> Back</button>
                <h1 className="bidspage_header">Add Bid</h1>
            </div>
        </header>
        <main>
            {calculationSettings.loading && <p role="status">Loading bid calculation settings…</p>}
            {calculationSettings.error && <p role="alert">{calculationSettings.error} <button type="button" onClick={calculationSettings.retry}>Retry calculation settings</button></p>}
            <ValidatedForm className="fieldsframe" autoComplete="off" onSubmit={handleAdd} aria-label="Add bid" renderFooter={(validationErrors) => (
                <div className="bid_decision_actions add_bid_submit_row">
                    <div className="add_bid_submit_errors">
                        {validationErrors}
                        {error && <p className="add_bid_error" role="alert">{error}</p>}
                    </div>
                    <button type="submit" className="bid_accept_button" disabled={calculationSettings.loading || !!calculationSettings.error}>+ Add Bid</button>
                </div>
            )}>
                {orderedSections.map(([title, fields]) => (
                    <fieldset className={`add_bid_section${['Appraisal Rates', 'Inspection Fees', 'Pricing'].includes(title) ? ' add_bid_pricing_section' : ''}${title === 'Asset Valuation' ? ' add_bid_asset_valuation' : ''}`} key={title}>
                        <legend>{title}</legend>
                        <div className={`add_bid_section_fields${contactFieldOrder[title] ? " add_bid_contact_fields" : ""}`}>
                            {title === 'Client Information' && (
                                <div className="bid_detail_field add_bid_client_select">
                                    <ClientTypeahead clients={clients} loading={clientsLoading} disabled={!!clientsError} onSelect={(client) => selectClient(String(client.id))} />
                                    {clientsError && <p role="alert" className="add_bid_error">{clientsError} <button type="button" className="bid_back_button" onClick={() => setClientAttempt((value) => value + 1)}>Retry</button></p>}
                                </div>
                            )}
                            {fields.map(([field, label, type = 'text']) => {
                                if (field === 'reportFormat' || field === 'rushFee') return null;
                                const assetPercentage = type === 'checkbox' && assetPercentages[field];
                                const checkboxValue = field === 'consolidationFee' && draft.appraisalType === CALCULATION_VALUATION
                                    && draft[field] && consolidationFee && `$${consolidationFee}`;
                                return <div className={`bid_detail_field add_bid_${field}${type === 'checkbox' ? ' add_bid_checkbox' : ''}`} key={field}>
                                    <label htmlFor={`add-${field}`}>{label}{assetPercentage && ` (${assetPercentage})`}</label>
                                    {['state', 'clientState'].includes(field) ? <StateTypeahead id={`add-${field}`} name={field} autoComplete="new-password" value={draft[field]} onChange={(value) => setDraft((previous) => ({ ...previous, [field]: value }))} /> : field === 'intendedUse' ? (
                                        <IntendedUseSelect id="add-intendedUse" name={field} options={calculationSettings.data?.intendedUses} value={draft[field]}
                                            onChange={(event) => setDraft({ ...draft, [field]: event.target.value })} />
                                    ) : field === 'intendedUser' ? (
                                        <ClientTypeahead id="add-intendedUser" clients={clients} loading={clientsLoading} company value={intendedUser}
                                            onChange={(value) => setDraft((previous) => ({ ...previous, intendedUser: value }))} />
                                    ) : ['propertyType', 'valueType'].includes(field) ? (
                                        <BidTypeSelect field={field} id={`add-${field}`} name={field} value={draft[field]}
                                            onChange={(event) => setDraft({ ...draft, [field]: event.target.value })} />
                                    ) : type === 'tier' ? (
                                        <select id={`add-${field}`} name={field} value={draft[field] || '1'} onChange={(event) => setDraft({ ...draft, [field]: event.target.value })}>{[1,2,3,4,5].map((tier) => <option key={tier} value={tier}>Tier {tier}</option>)}</select>
                                    ) : usesTiers && (['inspectionRate', 'appraisalRate', 'nonAppraisedInspectionRate'].includes(field) || (draft.reportFormat === 'Desktop' && field === 'nonAppraisalRate')) ? (
                                        <input id={`add-${field}`} readOnly value={subtotals[field].toFixed(2)} />
                                    ) : type === 'appraisalType' ? (
                                        <select id={`add-${field}`} name={field} required value={reportSelection(draft)} onChange={(event) => {
                                            const nextReport = reportFields(event.target.value);
                                            if (nextReport.appraisalType !== draft.appraisalType) appliedRateType.current = null;
                                            setDraft(withFeeDefaults({ ...draft, ...nextReport }));
                                        }}>
                                            <option value="">Select appraisal type</option>
                                            {reportChoices.map((choice) => <option key={choice}>{choice}</option>)}
                                        </select>
                                    ) : field === 'reportFormat' && draft.appraisalType === 'Machinery & Equipment (M&E)' ? (
                                        <select id={`add-${field}`} name={field} value={draft[field]} onChange={(event) => setDraft({ ...draft, [field]: event.target.value })}>
                                            <option value="">Select report format</option>
                                            <option value="Onsite">Onsite</option>
                                            <option value="Desktop">Desktop</option>
                                        </select>
                                    ) : type === 'status' || field === 'referenceNumber' ? (
                                        <input id={`add-${field}`} name={field} value={field === 'status' ? 'Pending' : referenceNumber} readOnly />
                                    ) : type === 'subtotal' ? (
                                        <input id={`add-${field}`} name={field} readOnly value={subtotals[field].toFixed(2)} />
                                    ) : type === 'total' ? (
                                        <><input id={`add-${field}`} name={field} value={calculationSettings.loading ? 'Loading…' : calculationSettings.error ? 'Unavailable' : totalBid} readOnly aria-describedby="total-bid-help" />
                                        {!calculationSettings.loading && !calculationSettings.error && Number(totalBid) <= 0 && <p className="add_bid_error">Calculated bid total must be greater than zero.</p>}</>
                                    ) : type === 'textarea' ? (
                                        <textarea autoComplete="off" id={`add-${field}`} name={field} rows={3} value={draft[field]} onChange={(event) => setDraft({ ...draft, [field]: event.target.value })} />
                                    ) : (
                                        <input id={`add-${field}`} name={field} type={type} autoComplete={contactFieldOrder[title] ? "new-password" : "off"} data-1p-ignore="true" data-lpignore="true" data-bwignore="true"
                                            min={type === 'number' ? 0 : undefined}
                                            step={type === 'number' ? (['completionDays', 'additionalLocations', 'totalInspectedItems', 'totalNonInspectedItems'].includes(field) ? 1 : 0.01) : undefined}
                                            value={type === 'checkbox' ? undefined : draft[field]}
                                            checked={type === 'checkbox' ? draft[field] : undefined}
                                            aria-describedby={checkboxValue ? `add-${field}-value` : undefined}
                                            placeholder={type !== 'checkbox' ? `Enter ${label.toLowerCase()}` : undefined}
                                            required={field === 'businessName' || field === 'bidAmount'}
                                            disabled={field === 'discount' && !draft.pdfOnly}

                                            onChange={(event) => {
                                                if (field === 'bidAmount') appliedRateType.current = draft.appraisalType;
                                                const value = type === 'checkbox' ? event.target.checked : event.target.value;
                                                setDraft((previous) => {
                                                    const next = { ...previous, [field]: value };
                                                    if (field === 'date' || field === 'completionDays') next.valueDate = calculateValueDate(next.date, next.completionDays);
                                                    if (field === 'pdfOnly') next.discount = value ? feeDefault(next, 'discount') : '';
                                                    if (field === 'rush') next.rushFee = value ? feeDefault(next, 'rushDiscount') : '';
                                                    return next;
                                                });
                                                setError('');
                                            }} />
                                    )}
                                    {field === 'rush' && draft.rush && (
                                        <input id="add-rushFee" name="rushFee" aria-label="Rush Fee" className="add_bid_rush_fee"
                                            type="number" min="0" step="0.01" value={draft.rushFee}
                                            onChange={(event) => {
                                                setDraft({ ...draft, rushFee: event.target.value });
                                                setError('');
                                            }} />
                                    )}
                                    {checkboxValue && <span id={`add-${field}-value`} className="add_bid_checkbox_value">{checkboxValue}</span>}
                                </div>;
                            })}
                        </div>
                        {title === 'Pricing' && <p id="total-bid-help" className="add_bid_pricing_help">Total Bid = {isMachinery ? 'Inspection Total + Appraisal Total' : draft.appraisalType === CALCULATION_VALUATION ? 'CV Rate' : 'BV Rate'} + Rush Fee − PDF Discount + Consolidation Fee{!isMachinery && ' + Additional Charges'}. {isMachinery && draft.reportFormat === 'Desktop' ? ' Selected OLV and FLV percentages are added to the subtotal.' : ''}{draft.appraisalType !== CALCULATION_VALUATION && ` Consolidation adds $${consolidationFee || '0.00'} when selected.`}</p>}
                    </fieldset>
                ))}
            </ValidatedForm>
        </main>
        <footer className="bid_page_footer" />
        </div>
    );
}

export default AddBidpage;
