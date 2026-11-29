export const defaultIntendedUses = ['Business Planning', 'Commercial Lending'];

export default function IntendedUseSelect({ options = defaultIntendedUses, value = '', ...props }) {
    return (
        <select {...props} value={value ?? ''}>
            <option value="">Select intended use</option>
            {value && !options.includes(value) && <option value={value}>{value}</option>}
            {options.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
    );
}
