"use client";
import { City } from 'country-state-city';
import Select from 'react-select';
import type { OptionType } from './CountrySelect';

interface CitySelectProps {
  countryCode: string | null;
  stateCode: string | null;
  value: OptionType | null;
  onChange: (option: OptionType | null) => void;
  styles?: any;
}

export default function CitySelect({ countryCode, stateCode, value, onChange, styles }: CitySelectProps) {
  const options: OptionType[] = countryCode && stateCode
    ? City.getCitiesOfState(countryCode, stateCode).map((c) => ({ label: c.name, value: c.name }))
    : [];
  return (
    <Select
      options={options}
      value={value}
      onChange={onChange}
      classNamePrefix="select"
      placeholder={stateCode ? 'Selecciona una ciudad' : ''}
      isClearable
      isDisabled={!countryCode || !stateCode}
      styles={styles || {
        control: (base, state) => ({
          ...base,
          backgroundColor: '#232323',
          borderColor: state.isFocused ? '#F4D03F' : '#444',
          minHeight: '32px',
          height: '32px',
          fontSize: '12px',
          color: '#f3f3f3',
          boxShadow: 'none',
          paddingLeft: '0.25rem',
        }),
        menu: (base) => ({ ...base, backgroundColor: '#232323', fontSize: '12px', color: '#f3f3f3', marginTop: 2 }),
        singleValue: (base) => ({ ...base, color: '#f3f3f3' }),
        input: (base) => ({ ...base, color: '#f3f3f3' }),
        placeholder: (base) => ({ ...base, color: '#aaa', fontSize: '12px' }),
        option: (base, state) => ({
          ...base,
          backgroundColor: state.isFocused ? '#333' : '#232323',
          color: '#f3f3f3',
          fontSize: '12px',
        }),
        dropdownIndicator: (base) => ({ ...base, color: '#aaa', padding: 2 }),
        indicatorSeparator: (base) => ({ ...base, backgroundColor: '#444' }),
        clearIndicator: (base) => ({ ...base, color: '#aaa', padding: 2 }),
      }}
    />
  );
}
