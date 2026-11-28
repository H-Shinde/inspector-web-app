jest.mock('../../node_modules/react', () => jest.requireActual('react'));
import { fireEvent, render, screen } from '@testing-library/react';
import ProfileSetup from '../../src/components/ProfileSetup';
import terms from '../../src/inspectorTerms.json';

beforeEach(() => {
    global.ResizeObserver = class { observe() {} disconnect() {} };
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
});
test('opens supplied terms and preserves registration fields when returning', () => {
    render(<ProfileSetup email="invited@example.com" />);
    fireEvent.change(screen.getByLabelText('Inspector *'), { target: { value: 'Inspector Name' } });
    fireEvent.click(screen.getByLabelText('Read terms and conditions'));
    expect(screen.getByText('1. Independent Contractor Relationship')).toBeInTheDocument();
    expect(screen.getByText('14. Entire Agreement')).toBeInTheDocument();
    expect(screen.getByText('Download original document').getAttribute('href')).toBe('/terms/inspection-terms-and-conditions.docx');
    fireEvent.click(screen.getByText('Back to registration'));
    expect(screen.queryByText('14. Entire Agreement')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Inspector *')).toHaveValue('Inspector Name');
    expect(screen.getByLabelText('Terms & Conditions')).not.toBeChecked();
    expect(terms.paragraphs).toHaveLength(96);
});
