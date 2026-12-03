import React from 'react';
import { RUBROS_GASTO_SANIDAD, RUBRO_OTRO } from '../types/cattle';

interface RubroGastoSelectProps {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  required?: boolean;
}

export const RubroGastoSelect: React.FC<RubroGastoSelectProps> = ({
  value,
  onChange,
  id,
  required = true,
}) => {
  const isStandard = (RUBROS_GASTO_SANIDAD as readonly string[]).includes(value);
  const selectValue = isStandard ? value : RUBRO_OTRO;

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const chosen = e.target.value;
    if (chosen === RUBRO_OTRO) {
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
        {RUBROS_GASTO_SANIDAD.map((rubro) => (
          <option key={rubro} value={rubro}>
            {rubro}
          </option>
        ))}
        <option value={RUBRO_OTRO}>{RUBRO_OTRO}</option>
      </select>

      {selectValue === RUBRO_OTRO && (
        <input
          type="text"
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Escribe el rubro o categoría del gasto..."
          className="w-full px-3 py-2 text-sm border border-[#40916C] rounded-md bg-[#F7FBF8] focus:outline-none focus:ring-2 focus:ring-[#40916C]"
        />
      )}
    </div>
  );
};
