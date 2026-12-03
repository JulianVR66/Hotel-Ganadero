import React from 'react';
import { RAZAS_GANADO, RAZA_OTRA } from '../types/cattle';

interface RazaGanadoSelectProps {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  required?: boolean;
}

export const RazaGanadoSelect: React.FC<RazaGanadoSelectProps> = ({
  value,
  onChange,
  id,
  required = true,
}) => {
  const isStandard = (RAZAS_GANADO as readonly string[]).includes(value);
  const selectValue = isStandard ? value : RAZA_OTRA;

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const chosen = e.target.value;
    if (chosen === RAZA_OTRA) {
      onChange(isStandard ? '' : value);
    } else {
      onChange(chosen);
    }
  };

  return (
    <div className="space-y-2">
      <select
        id={id}
        value={selectValue}
        onChange={handleSelectChange}
        className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#40916C]"
      >
        {RAZAS_GANADO.map((raza) => (
          <option key={raza} value={raza}>
            {raza}
          </option>
        ))}
        <option value={RAZA_OTRA}>{RAZA_OTRA}</option>
      </select>

      {selectValue === RAZA_OTRA && (
        <input
          type="text"
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Escribe la raza o cruce..."
          className="w-full px-3 py-2 text-sm border border-[#40916C] rounded-md bg-[#F7FBF8] focus:outline-none focus:ring-2 focus:ring-[#40916C]"
        />
      )}
    </div>
  );
};
