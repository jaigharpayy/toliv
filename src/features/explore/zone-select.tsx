import { useId, useRef, useState } from "react";
import { Check, ChevronDown, MapPin, type LucideIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";

/** Custom dropdown built on the shared Popover + Command (cmdk) primitives. Options always come from the caller. */
export function OptionSelect({
  label,
  options,
  value,
  onChange,
  placeholder = "",
  icon: Icon = MapPin,
  searchPlaceholder,
  emptyText = "",
}: {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (option: string) => void;
  /** Shown when there is nothing to choose (loading, error or no options). */
  placeholder?: string;
  /** Icon beside the value and each option. */
  icon?: LucideIcon;
  /** When given, a search box with this placeholder filters the options. Omit for short fixed lists. */
  searchPlaceholder?: string;
  /** Message when a search matches nothing (only used with searchPlaceholder). */
  emptyText?: string;
}) {
  const [open, setOpen] = useState(false);
  const labelId = useId();
  const listId = useId();
  const commandRef = useRef<HTMLDivElement>(null);
  const disabled = !options.length;
  return (
    <div className="field-label zone-select">
      <span id={labelId}>{label}</span>
      <Popover open={open && !disabled} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            className="zone-select-trigger"
            aria-labelledby={labelId}
            aria-expanded={open && !disabled}
            aria-controls={listId}
            aria-haspopup="listbox"
            disabled={disabled}
          >
            <Icon aria-hidden className="zone-select-pin" />
            <span className="zone-select-value">{value || placeholder}</span>
            <ChevronDown aria-hidden className="zone-select-chevron" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={6}
          className="zone-select-panel"
          collisionPadding={12}
          // Without a search box, focus the list itself so arrow keys and Enter reach cmdk's key handling.
          onOpenAutoFocus={(event) => {
            if (!searchPlaceholder) {
              event.preventDefault();
              commandRef.current?.focus();
            }
          }}
        >
          <Command
            loop
            ref={commandRef}
            tabIndex={-1}
            className="zone-select-command"
            defaultValue={value}
          >
            {searchPlaceholder && (
              <CommandInput placeholder={searchPlaceholder} aria-label={searchPlaceholder} />
            )}
            <CommandList id={listId} aria-labelledby={labelId} className="zone-select-list">
              {searchPlaceholder && <CommandEmpty>{emptyText}</CommandEmpty>}
              {options.map((option) => {
                const selected = option === value;
                return (
                  <CommandItem
                    key={option}
                    value={option}
                    data-current={selected || undefined}
                    className="zone-select-option"
                    onSelect={() => {
                      onChange(option);
                      setOpen(false);
                    }}
                  >
                    <Icon aria-hidden />
                    <span>{option}</span>
                    {selected && (
                      <>
                        <Check aria-hidden className="zone-select-check" />
                        <span className="sr-only">(selected)</span>
                      </>
                    )}
                  </CommandItem>
                );
              })}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

/** Searchable zone picker used on /relocate. */
export function ZoneSelect({
  label,
  zones,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  zones: readonly string[];
  value: string;
  onChange: (zone: string) => void;
  placeholder: string;
}) {
  return (
    <OptionSelect
      label={label}
      options={zones}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      searchPlaceholder="Search zones"
      emptyText="No matching zone."
    />
  );
}
