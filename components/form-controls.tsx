"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { sanitizeTemplateMarkup } from "@/lib/template-and-scoring";

export function RichTextEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastEmittedValue = useRef<string | null>(null);

  useEffect(() => {
    const sanitizedValue = sanitizeTemplateMarkup(value);
    if (lastEmittedValue.current === sanitizedValue) {
      lastEmittedValue.current = null;
      return;
    }
    if (editorRef.current && editorRef.current.innerHTML !== sanitizedValue) {
      editorRef.current.innerHTML = sanitizedValue;
    }
  }, [value]);

  return (
    <div
      ref={editorRef}
      className="configure-rich-editor"
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-label="Template message rich text editor"
      onInput={(event) => {
        const sanitizedValue = sanitizeTemplateMarkup(event.currentTarget.innerHTML);
        lastEmittedValue.current = sanitizedValue;
        onChange(sanitizedValue);
      }}
    />
  );
}

export function SearchableInput({
  label,
  name,
  value,
  options,
  placeholder,
  required = false,
}: {
  label: string;
  name: string;
  value: string;
  options: string[];
  placeholder: string;
  required?: boolean;
}) {
  const [query, setQuery] = useState(value);
  const [isOpen, setIsOpen] = useState(false);

  const matches = options
    .filter((option) => option.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 10);

  return (
    <div className="searchable-field">
      <label htmlFor={name}>{label}</label>
      <div className="searchable-control">
        <Search size={16} aria-hidden="true" />
        <input
          id={name}
          name={name}
          required={required}
          value={query}
          onFocus={() => setIsOpen(true)}
          onBlur={() => setIsOpen(false)}
          onChange={(event) => {
            setQuery(event.target.value);
            setIsOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setIsOpen(false);
          }}
          placeholder={placeholder}
          autoComplete="off"
        />
        {isOpen && matches.length > 0 && (
          <div className="search-options" role="listbox" aria-label={`${label} suggestions`}>
            {matches.map((option) => (
              <button
                type="button"
                role="option"
                aria-selected={query === option}
                key={option}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  setQuery(option);
                  setIsOpen(false);
                }}
              >
                {option}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function SearchableMultiSelect({
  name,
  label,
  initialValues,
  options,
  placeholder,
}: {
  name: string;
  label: string;
  initialValues: string[];
  options: string[];
  placeholder: string;
}) {
  const [selectedValues, setSelectedValues] = useState(initialValues);
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const normalizedQuery = query.trim().toLowerCase();
  const matches = options
    .filter(
      (option) =>
        option.toLowerCase().includes(normalizedQuery) &&
        !selectedValues.some((selected) => selected.toLowerCase() === option.toLowerCase()),
    )
    .slice(0, 8);

  const addValue = (value: string) => {
    const trimmedValue =
      options.find((option) => option.toLowerCase() === value.trim().toLowerCase()) ?? value.trim();
    if (
      trimmedValue &&
      !selectedValues.some((selected) => selected.toLowerCase() === trimmedValue.toLowerCase())
    ) {
      setSelectedValues((current) => [...current, trimmedValue]);
    }
    setQuery("");
    setIsOpen(false);
  };

  return (
    <div className="multi-select-field">
      <label htmlFor={`${name}-search`}>{label}</label>
      <div className="multi-select-control">
        <div className="multi-select-search">
          <Search size={16} aria-hidden="true" />
          <input
            id={`${name}-search`}
            value={query}
            onFocus={() => setIsOpen(true)}
            onBlur={() => setIsOpen(false)}
            onChange={(event) => {
              setQuery(event.target.value);
              setIsOpen(true);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && query.trim()) {
                event.preventDefault();
                addValue(query);
              }
            }}
            placeholder={placeholder}
            autoComplete="off"
          />
        </div>
        {isOpen && (matches.length > 0 || (normalizedQuery && !selectedValues.some((s) => s.toLowerCase() === normalizedQuery))) && (
          <div className="search-options" role="listbox" aria-label={`${label} suggestions`}>
            {matches.map((option) => (
              <button
                type="button"
                role="option"
                aria-selected={selectedValues.includes(option)}
                key={option}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => addValue(option)}
              >
                {option}
              </button>
            ))}
            {normalizedQuery &&
              !matches.some((option) => option.toLowerCase() === normalizedQuery) &&
              !selectedValues.some((selected) => selected.toLowerCase() === normalizedQuery) && (
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => addValue(query)}
                >
                  Add “{query.trim()}”
                </button>
              )}
          </div>
        )}
        {selectedValues.length > 0 && (
          <div className="selected-values">
            {selectedValues.map((value) => (
              <span className="selection-chip" key={value}>
                {value}
                <button
                  type="button"
                  aria-label={`Remove ${value}`}
                  onClick={() =>
                    setSelectedValues((current) => current.filter((selected) => selected !== value))
                  }
                >
                  <X size={13} />
                </button>
              </span>
            ))}
          </div>
        )}
        {selectedValues.map((value) => (
          <input type="hidden" name={name} value={value} key={`${name}-${value}`} />
        ))}
      </div>
    </div>
  );
}

export function CompanyTypeSelection({
  initialTypes,
  initiallyOpenToAny,
}: {
  initialTypes: string[];
  initiallyOpenToAny: boolean;
}) {
  const [selectedTypes, setSelectedTypes] = useState(initialTypes);
  const [openToAny, setOpenToAny] = useState(initiallyOpenToAny);
  const companyTypes = ["MAANG", "Product", "StartUp", "Service", "Enterprise"];

  const toggleCompanyType = (companyType: string) => {
    setOpenToAny(false);
    setSelectedTypes((current) =>
      current.includes(companyType)
        ? current.filter((type) => type !== companyType)
        : [...current, companyType],
    );
  };

  return (
    <div className="company-targets">
      <label className="any-company-option">
        <input
          type="checkbox"
          checked={openToAny}
          onChange={(event) => {
            setOpenToAny(event.target.checked);
            if (event.target.checked) setSelectedTypes([]);
          }}
        />
        <span>
          <strong>Any company type</strong>
          <small>I’m focused on finding a job; company type doesn’t matter.</small>
        </span>
      </label>
      <div className="company-type-options">
        {companyTypes.map((companyType) => (
          <label key={companyType}>
            <input
              type="checkbox"
              checked={selectedTypes.includes(companyType)}
              onChange={() => toggleCompanyType(companyType)}
            />
            {companyType}
          </label>
        ))}
      </div>
      {selectedTypes.map((companyType) => (
        <input type="hidden" name="companyTypes" value={companyType} key={companyType} />
      ))}
      <input type="hidden" name="anyCompanyType" value={String(openToAny)} />
    </div>
  );
}
