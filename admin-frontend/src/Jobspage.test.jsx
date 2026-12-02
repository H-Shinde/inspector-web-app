import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Jobspage from './Jobspage';
import { getJob, listJobDocuments, updateJob } from './jobsApi';
jest.mock('./jobsApi', () => ({ ...jest.requireActual('./jobsApi'), getJob: jest.fn(), listJobs: jest.fn(), listJobDocuments: jest.fn(), updateJob: jest.fn() }));
jest.mock('./useInspectorDirectory', () => () => ({ inspectors: [{ id: 7, name: 'Database Inspector', distanceMiles: 2 }], loading: false, error: '' }));
jest.mock('./SendJobToInspector', () => () => null);
jest.mock('./ItemImage', () => () => null);
jest.mock('datatables.net-react', () => {
    const Table = ({ data, slots }) => <table><tbody>{data.map((item) => <tr key={item.itemId} data-item-id={item.itemId} tabIndex={0} aria-label={`Open item ${item.name}`}><td>{item.name}</td><td>{slots?.[6]?.(null, null, item)}</td></tr>)}</tbody></table>;
    Table.use = () => {}; return Table;
});
jest.mock('datatables.net-dt', () => ({}));
let saved;
beforeEach(() => {
    jest.clearAllMocks(); sessionStorage.clear();
    window.history.replaceState(null, '', '/Jobspage?jobId=42');
    saved = { id: 42, sourceBidId: 52, sourceBidReference: 'BID-000052', referenceNumber: 'JOB-000042', name: 'Contact', businessName: 'Database Job', clientEmail: 'client@example.com', intendedUse: 'Financing', totalBid: '1250.00', status: 'Unassigned', inspector: '', inspectorId: null, items: [], sectionDetails: {}, revision: 0 };
    getJob.mockImplementation(async () => saved);
    updateJob.mockImplementation(async (id, changes) => {
        const sectionDetails = { ...saved.sectionDetails };
        for (const [section, values] of Object.entries(changes.sectionDetails || {})) sectionDetails[section] = { ...sectionDetails[section], ...values };
        saved = { ...saved, ...changes, sectionDetails, revision: saved.revision + 1 };
        if (changes.inspectorId === 7) { saved.inspector = 'Database Inspector'; saved.status = 'Assigned'; }
        return saved;
    });
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
    Object.defineProperty(global, 'crypto', { configurable: true, value: { randomUUID: () => 'new-item-id' } });
});
async function open() { render(<Jobspage />); await screen.findByDisplayValue('Contact'); }
test('opens saved agreements and inspection request history from the Documents sidebar', async () => {
    listJobDocuments.mockResolvedValue({
        hasAgreement: true,
        documents: [{ id: 3, createdAt: '2026-12-02T20:00:00Z', email: { to: 'inspector@example.com', subject: 'Inspection request', body: 'Please review the job.' } }],
    });
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Documents' }));
    const agreement = await screen.findByRole('region', { name: 'Engagement agreement' });
    expect(within(agreement).getByRole('link', { name: 'View PDF' })).toHaveAttribute('href', '/api/jobs/42/documents/agreement/');
    const history = screen.getByRole('region', { name: 'Inspection request history' });
    expect(within(history).getByRole('link', { name: 'Download PDF' })).toHaveAttribute('href', '/api/jobs/42/documents/3/');
    fireEvent.click(within(history).getByText('View generated email'));
    expect(within(history).getByText('Please review the job.')).toBeVisible();
});
test('loads the server job instead of browser demo data', async () => {
    sessionStorage.setItem('availableJobs', JSON.stringify([{ id: 42, name: 'Stale browser job' }]));
    await open();
    expect(getJob).toHaveBeenCalledWith('42', expect.anything());
    expect(screen.queryByDisplayValue('Stale browser job')).not.toBeInTheDocument();
    const information = within(screen.getByRole('region', { name: 'Job Information' }));
    expect(within(information.getByRole('region', { name: 'Client Information' })).getByLabelText('Client email')).toHaveValue('client@example.com');
    expect(within(information.getByRole('region', { name: 'Appraisal Details' })).getByLabelText('Intended use')).toHaveValue('Financing');
    expect(within(information.getByRole('region', { name: 'Pricing' })).getByLabelText('Total bid')).toHaveValue('1250.00');
});
test('saves numeric section edits sequentially with current revisions', async () => {
    await open(); fireEvent.click(screen.getByRole('button', { name: 'Valuation & Fees' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('Total Appraisal'), { target: { value: '100' } });
    fireEvent.change(screen.getByLabelText('Total'), { target: { value: '150' } });
    await waitFor(() => expect(updateJob).toHaveBeenCalledTimes(2));
    expect(updateJob.mock.calls[0][1]).toMatchObject({ revision: 0, sectionDetails: { 'Inspection Fees': { totalAppraisal: '100' } } });
    expect(updateJob.mock.calls[1][1]).toMatchObject({ revision: 1, sectionDetails: { 'Inspection Fees': { total: '150' } } });
    expect(sessionStorage.getItem('jobSectionDetails')).toBeNull();
});
test('assigns a database inspector on the job', async () => {
    await open(); fireEvent.click(screen.getByRole('button', { name: 'Assign Inspector' }));
    fireEvent.change(screen.getByLabelText('Assign inspector'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Assign inspector' }));
    await waitFor(() => expect(updateJob).toHaveBeenCalledWith(42, { inspectorId: 7, revision: 0 }));
});
test('warns before saving an excess quantity and blocks the save with an error', async () => {
    saved.expectedItemCount = 8;
    saved.expectedAppraisedItemCount = 5;
    saved.items = [{ itemId: 'existing', name: 'Desk', qty: '3' }];
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Items' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Add item' }));
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.change(dialog.getByLabelText('Name'), { target: { value: 'Chair' } });
    fireEvent.change(dialog.getByLabelText('Quantity'), { target: { value: '3' } });
    expect(dialog.getByRole('status')).toHaveTextContent('The bid limit is 5');
    fireEvent.click(dialog.getByRole('button', { name: 'Add item' }));
    expect(dialog.getByRole('alert')).toHaveTextContent('A total of 6 appraised units exceeds the bid limit of 5');
    expect(updateJob).not.toHaveBeenCalled();
    fireEvent.change(dialog.getByLabelText('Appraised'), { target: { value: 'no' } });
    expect(dialog.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Add item' }));
    await waitFor(() => expect(updateJob).toHaveBeenCalledTimes(1));
    expect(updateJob.mock.calls[0][1].items[1]).toMatchObject({ qty: '3', appraised: false });
});
test('adds an item through Django and closes only after success', async () => {
    await open(); fireEvent.click(screen.getByRole('button', { name: 'Items' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Add item' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Forklift' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }));
    await screen.findByText('Forklift');
    expect(updateJob).toHaveBeenCalledWith(42, { revision: 0, items: [{ name: 'Forklift', itemId: 'new-item-id' }] });
    expect(sessionStorage.getItem('jobItems')).toBeNull();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
test('retains item draft when saving fails', async () => {
    updateJob.mockRejectedValueOnce(new Error('Server unavailable'));
    await open(); fireEvent.click(screen.getByRole('button', { name: 'Items' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Add item' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Forklift' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }));
    await screen.findByText('Unable to save the item. Please try again.');
    expect(screen.getByLabelText('Name')).toHaveValue('Forklift');
});
test('does not save negative fees', async () => {
    await open(); fireEvent.click(screen.getByRole('button', { name: 'Valuation & Fees' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('Total Appraisal'), { target: { value: '-1' } });
    expect(updateJob).not.toHaveBeenCalled();
});
test('keeps job section fields read-only until Edit is selected', async () => {
    await open(); fireEvent.click(screen.getByRole('button', { name: 'Valuation & Fees' }));
    expect(screen.getByLabelText('Total Appraisal')).toHaveAttribute('readonly');
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Total Appraisal')).not.toHaveAttribute('readonly');
    fireEvent.click(screen.getByRole('button', { name: 'Done Editing' }));
    expect(screen.getByLabelText('Total Appraisal')).toHaveAttribute('readonly');
});
test('shows load errors and retries', async () => {
    getJob.mockRejectedValueOnce(new Error('Job not found'));
    render(<Jobspage />); expect(await screen.findByRole('alert')).toHaveTextContent('Job not found');
    fireEvent.click(screen.getByRole('button', { name: 'Reload job' }));
    await screen.findByDisplayValue('Contact');
});

test('edits and deletes items through the job API', async () => {
    saved.items = [{ itemId: 'item-1', name: 'Old item' }];
    await open(); fireEvent.click(screen.getByRole('button', { name: 'Items' }));
    fireEvent.click(screen.getByText('Old item'));
    expect(screen.queryByRole('button', { name: 'View Old item' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit item' }));
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Name'), { target: { value: 'Updated item' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(saved.items[0].name).toBe('Updated item');
    fireEvent.click(screen.getByRole('button', { name: /Back to Items/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Updated item' }));
    await waitFor(() => expect(screen.queryByText('Updated item')).not.toBeInTheDocument());
    expect(saved.items).toEqual([]);
});
test('imports CSV items into Django', async () => {
    await open(); fireEvent.click(screen.getByRole('button', { name: 'Items' }));
    const file = new File(['Name,Year\nCSV Forklift,2020'], 'items.csv', { type: 'text/csv' });
    fireEvent.change(screen.getByLabelText('Upload items CSV'), { target: { files: [file] } });
    await screen.findByText('CSV Forklift');
    expect(saved.items[0]).toMatchObject({ name: 'CSV Forklift', year: '2020' });
});
test('completed jobs display read-only item controls', async () => {
    saved.status = 'Complete';
    await open();
    expect(screen.getByRole('button', { name: 'Approve & complete' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Items' }));
    expect(screen.getByRole('button', { name: '+ Add item' })).toBeDisabled();
});


test('opens items by keyboard and cancels edits without saving', async () => {
    saved.items = [{ itemId: 'item-1', name: 'Old item' }];
    await open(); fireEvent.click(screen.getByRole('button', { name: 'Items' }));
    fireEvent.keyDown(screen.getByRole('row', { name: 'Open item Old item' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Edit item' }));
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Name'), { target: { value: 'Unsaved' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(updateJob).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('Old item')).toBeInTheDocument();
});
