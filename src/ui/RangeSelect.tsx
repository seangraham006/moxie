import { Select } from './Select';

export const RANGES = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '365', label: 'Last year' },
];

/** The period picker shared by History and Insights. Values are numbers of days, as strings. */
export function RangeSelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <Select value={value} options={RANGES} onChange={onChange} />;
}
