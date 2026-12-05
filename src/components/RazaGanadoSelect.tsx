import React, { useMemo, useState } from 'react';
import { RAZAS_GANADO, RAZA_OTRA } from '../types/cattle';

interface RazaGanadoSelectProps {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  required?: boolean;
  searchable?: boolean;
}

export const RazaGanadoSelect: React.FC<RazaGanadoSelectProps> = ({
  value,
  onChange,
  id,
  required = true,
  searchable = false,
}) => {
  const [filterText, setFilterText] = useState('');
  const isStandard = (RAZAS_GANADO as readonly string[]).includes(value);
  const selectValue = isStandard ? value : RAZA_OTRA;

  const filteredRazas = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return [...RAZAS_GANADO];
    const matches = RAZAS_GANADO.filter((r) => r.toLowerCase().includes(q));
    if (isStandard && !matches.includes(value as (typeof RAZAS_GANADO)[number])) {
      return [value as (typeof RAZAS_GANADO)[number], ...matches];
    }
    return matches;
  }, [filterText, isStandard, value]);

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
      {searchable && (
        <input
          type="text"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          placeholder={`Filtrar entre ${RAZAS_GANADO.length} razas...`}
          aria-label="Filtrar razas disponibles"
          className="w-full px-3 py-1.5 text-xs border border-[#D4DFD7] rounded-md bg-[#FAFBF9] focus:outline-none focus:ring-2 focus:ring-[#40916C]"
        />
      )}

      <select
        id={id}
        value={selectValue}
        onChange={handleSelectChange}
        className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#40916C]"
      >
        {filteredRazas.map((raza) => (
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
