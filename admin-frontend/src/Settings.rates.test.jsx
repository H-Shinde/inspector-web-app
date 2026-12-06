import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Settings from './Settings';
import { defaultCalculationRules, calculationTypes } from './bidCalculation';
import { tierTables } from './tierRates';
import { getBidSettings, saveBidSettings } from './bidSettingsApi';
jest.mock('./bidSettingsApi', () => ({ getBidSettings: jest.fn(), saveBidSettings: jest.fn() }));
const data = { rules: defaultCalculationRules, defaults: defaultCalculationRules, types: calculationTypes, tierRates: tierTables, valuationRates: { cvRate: '425.50', bvRate: '850.00' }, fields: [{ field: 'orderlyLiquidationValue', label: 'OLV' }, { field: 'discount', label: 'PDF discount' }, { field: 'rushDiscount', label: 'Rush surcharge' }, { field: 'additionalCharges', label: 'Additional charges' }] };
beforeEach(() => { jest.clearAllMocks(); getBidSettings.mockResolvedValue(data); saveBidSettings.mockImplementation(async (rules, tables, valuationRates) => ({ ...data, rules, tierRates: tables, valuationRates })); });
test('both default rates can be edited and saved from the same settings view', async () => {
    render(<Settings />);
    await screen.findByLabelText('Bid type');
    expect(screen.getByRole('region', { name: 'Tier rate tables' })).toBeInTheDocument();
    for (const title of ['Inspection Rate Inspected', 'Appraisal Rate of the Non-Inspected', 'Appraisal Rate Inspected']) {
        expect(screen.getByText(title, { exact: true })).toBeInTheDocument();
    }
    expect(screen.getByLabelText('BV Rate')).toHaveValue(850);
    expect(screen.getByLabelText('CV Rate')).toHaveValue(425.5);
    fireEvent.change(screen.getByLabelText('BV Rate'), { target: { value: '950' } });
    fireEvent.change(screen.getByLabelText('CV Rate'), { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Settings' }));
    await waitFor(() => expect(saveBidSettings).toHaveBeenCalledWith(expect.anything(), expect.anything(), { bvRate: '950', cvRate: '500' }));
    fireEvent.change(screen.getByLabelText('Bid type'), { target: { value: calculationTypes[0] } });
    expect(screen.queryByRole('region', { name: 'Tier rate tables' })).not.toBeInTheDocument();
    expect(screen.queryByText('OLV')).not.toBeInTheDocument();
    expect(screen.queryByText('Additional charges')).not.toBeInTheDocument();
});

test('adds an Intended Use option to saved settings', async () => {
    const intendedUses = ['Business Planning', 'Commercial Lending', 'Estate Planning'];
    const settings = { ...data, fields: [{ field: 'other', label: 'Other' }, ...data.fields] };
    getBidSettings.mockResolvedValue(settings);
    saveBidSettings.mockResolvedValue({ ...settings, intendedUses });
    render(<Settings />);
    const optionInput = await screen.findByLabelText('New intended use');
    const card = screen.getByRole('region', { name: 'Intended Use options' });
    expect(card).toHaveClass('settings_rule_card');
    expect(card.previousElementSibling).toContainElement(screen.getByRole('heading', { name: 'Other', exact: true }));
    expect(screen.getByText('Business Planning')).toBeInTheDocument();
    expect(screen.getByText('Commercial Lending')).toBeInTheDocument();
    fireEvent.change(optionInput, { target: { value: ' Estate Planning ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add option' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Settings' }));
    await screen.findByText('Settings saved.');
    expect(saveBidSettings).toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.anything(), intendedUses);
    expect(screen.getByText('Estate Planning')).toBeInTheDocument();
});

test('can remove all Intended Use options and save the empty list', async () => {
    saveBidSettings.mockResolvedValue({ ...data, intendedUses: [] });
    render(<Settings />);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove Business Planning' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Commercial Lending' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save Settings' }));

    await screen.findByText('Settings saved.');
    expect(saveBidSettings).toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.anything(), []);
    expect(screen.getByText('No options configured.')).toBeInTheDocument();
});
