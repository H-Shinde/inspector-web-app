const choices = {
    propertyType: ['Commercial', 'Industrial', 'Personal'],
    valueType: ['FMV', 'FMVR', 'OLV', 'FLV'],
};

export default function BidTypeSelect({ field, value, ...props }) {
    const options = choices[field];
    return (
        <select {...props} value={value ?? ''}>
            <option value="">{field === 'propertyType' ? 'Select property type' : 'Select value type'}</option>
            {value && !options.includes(value) && <option value={value} disabled>{value}</option>}
            {options.map((type) => <option key={type} value={type}>{type}</option>)}
        </select>
    );
}
