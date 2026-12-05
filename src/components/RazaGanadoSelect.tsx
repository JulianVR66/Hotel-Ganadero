import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { RAZAS_GANADO, RAZA_OTRA } from '../types/cattle';

interface RazaGanadoSelectProps {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  required?: boolean;
  searchable?: boolean;
}

const normalizeSearchText = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const matchesRazaQuery = (raza: string, query: string): boolean => {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;
  const normalizedRaza = normalizeSearchText(raza);
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  return tokens.every((token) => normalizedRaza.includes(token));
};

export const RazaGanadoSelect: React.FC<RazaGanadoSelectProps> = ({
  value,
  onChange,
  id,
  required = true,
  searchable = false,
}) => {
  const [filterText, setFilterText] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const isStandard = (RAZAS_GANADO as readonly string[]).includes(value);
  const selectValue = isStandard ? value : RAZA_OTRA;
  const hasFilter = searchable && filterText.trim().length > 0;

  const filteredRazas = useMemo(() => {
    if (!hasFilter) return [...RAZAS_GANADO];
    return RAZAS_GANADO.filter((r) => matchesRazaQuery(r, filterText));
  }, [filterText, hasFilter]);

  useEffect(() => {
    if (!searchable) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [searchable]);

  const handleFilterChange = (nextText: string) => {
    setFilterText(nextText);
    const trimmed = nextText.trim();
    if (!trimmed) {
      setIsDropdownOpen(false);
      setHighlightedIndex(0);
      return;
    }

    const matches = RAZAS_GANADO.filter((r) => matchesRazaQuery(r, trimmed));
    setIsDropdownOpen(true);
    setHighlightedIndex(0);

    // Sincronizar automáticamente el menú desplegable inferior con la primera coincidencia
    if (matches.length > 0) {
      const currentMatches =
        isStandard && matches.includes(value as (typeof RAZAS_GANADO)[number]);
      if (!currentMatches) {
        onChange(matches[0]);
      }
    }
  };

  const handlePickBreed = (raza: string) => {
    onChange(raza);
    setFilterText('');
    setIsDropdownOpen(false);
    setHighlightedIndex(0);
  };

  const handleUseCustomFromFilter = () => {
    const customName = filterText.trim();
    onChange(customName);
    setFilterText('');
    setIsDropdownOpen(false);
    setHighlightedIndex(0);
  };

  const handleClearFilter = () => {
    setFilterText('');
    setIsDropdownOpen(false);
    setHighlightedIndex(0);
  };

  const handleFilterKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!hasFilter) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIsDropdownOpen(true);
      if (filteredRazas.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % filteredRazas.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIsDropdownOpen(true);
      if (filteredRazas.length > 0) {
        setHighlightedIndex(
          (prev) => (prev - 1 + filteredRazas.length) % filteredRazas.length
        );
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredRazas.length > 0) {
        const picked =
          filteredRazas[Math.min(highlightedIndex, filteredRazas.length - 1)];
        handlePickBreed(picked);
      } else {
        handleUseCustomFromFilter();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsDropdownOpen(false);
    }
  };

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const chosen = e.target.value;
    if (chosen === RAZA_OTRA) {
      onChange(isStandard ? '' : value);
    } else {
      onChange(chosen);
    }
    if (hasFilter) {
      setFilterText('');
      setIsDropdownOpen(false);
    }
  };

  const selectDisplayValue =
    hasFilter && filteredRazas.length === 0 && selectValue !== RAZA_OTRA
      ? '__NO_MATCH__'
      : selectValue;

  return (
    <div ref={containerRef} className="space-y-2 relative">
      {searchable && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#52796F] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filterText}
            onFocus={() => {
              if (filterText.trim()) setIsDropdownOpen(true);
            }}
            onChange={(e) => handleFilterChange(e.target.value)}
            onKeyDown={handleFilterKeyDown}
            placeholder={`Buscar entre ${RAZAS_GANADO.length} razas (ej: Brahman, Cebú, Angus)...`}
            aria-label="Filtrar razas disponibles"
            className="w-full pl-8 pr-20 py-1.5 text-xs border border-[#D4DFD7] rounded-md bg-[#FAFBF9] focus:outline-none focus:ring-2 focus:ring-[#40916C] focus:bg-white"
          />
          {hasFilter && (
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#E8F3EC] text-[#1B4332]">
                {filteredRazas.length}
              </span>
              <button
                type="button"
                onClick={handleClearFilter}
                aria-label="Limpiar búsqueda de raza"
                className="p-0.5 text-[#52796F] hover:text-[#1B4332] rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {isDropdownOpen && hasFilter && (
            <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-[#40916C] rounded-md shadow-lg max-h-48 overflow-y-auto">
              <div className="px-2.5 py-1 text-[10px] font-semibold text-[#52796F] bg-[#F7FBF8] border-b border-[#E4EDE7] flex items-center justify-between">
                <span>
                  {filteredRazas.length > 0
                    ? `${filteredRazas.length} coincidencia${filteredRazas.length === 1 ? '' : 's'}`
                    : 'Sin coincidencias en el catálogo'}
                </span>
                <span>Enter para elegir</span>
              </div>

              {filteredRazas.length > 0 ? (
                filteredRazas.map((raza, idx) => {
                  const isActive = idx === highlightedIndex;
                  const isSelected = raza === value;
                  return (
                    <button
                      key={raza}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => handlePickBreed(raza)}
                      className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between transition-colors ${
                        isActive
                          ? 'bg-[#E8F3EC] text-[#1B4332] font-semibold'
                          : 'text-[#1B4332] hover:bg-[#F3F8F5]'
                      }`}
                    >
                      <span>{raza}</span>
                      {isSelected && (
                        <span className="text-[10px] text-[#2D6A4F] font-semibold">
                          Seleccionada
                        </span>
                      )}
                    </button>
                  );
                })
              ) : (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleUseCustomFromFilter}
                  className="w-full text-left px-3 py-2 text-xs text-[#1B4332] hover:bg-[#E8F3EC] font-medium"
                >
                  Usar &ldquo;{filterText.trim()}&rdquo; como raza personalizada
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <select
        id={id}
        value={selectDisplayValue}
        onChange={handleSelectChange}
        className="w-full px-3 py-2 text-sm border border-[#CBD7CE] rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-[#40916C]"
      >
        {hasFilter && filteredRazas.length === 0 && (
          <option value="__NO_MATCH__" disabled>
            Sin coincidencias para &ldquo;{filterText.trim()}&rdquo;
          </option>
        )}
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
