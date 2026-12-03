import React from 'react';
import { CATEGORIAS_GANADO, CATEGORIA_OTRA } from '../types/cattle';

interface CategorySelectProps {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  required?: boolean;
}

export const CategorySelect: React.FC<CategorySelectProps> = ({
  value,
  onChange,
  id,
  required = true,
}) => {
  const isStandard = (CATEGORIAS_GANADO as readonly string[]).includes(value);
  const selectValue = isStandard ? value : CATEGORIA_OTRA;

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const chosen = e.target.value;
    if (chosen === CATEGORIA_OTRA) {
      // Si ya era personalizada, mantenerla; si venía de una estándar, limpiar para escribir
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
        {CATEGORIAS_GANADO.map((cat) => (
          <option key={cat} value={cat}>
            {cat}
          </option>
        ))}
        <option value={CATEGORIA_OTRA}>{CATEGORIA_OTRA}</option>
      </select>

      {selectValue === CATEGORIA_OTRA && (
        <input
          type="text"
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Escribe la categoría o tipo de ganado..."
          className="w-full px-3 py-2 text-sm border border-[#40916C] rounded-md bg-[#F7FBF8] focus:outline-none focus:ring-2 focus:ring-[#40916C]"
        />
      )}
    </div>
  );
};
