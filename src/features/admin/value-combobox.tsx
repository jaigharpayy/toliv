// Searchable single-value picker for free-text property fields (zone, locality).
// Existing values come from stored properties; a new value is only kept in the
// caller's draft and is persisted when the property itself is saved.
import { useState } from "react";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";

/** Trim and collapse inner whitespace. */
export function cleanValue(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

/** Comparison key: whitespace-collapsed, case-insensitive. */
export function valueKey(value: string) {
  return cleanValue(value).toLowerCase();
}

/** Case/whitespace-insensitive distinct values, first spelling wins, sorted. */
export function distinctValues(values: string[]) {
  const seen = new Map<string, string>();
  for (const v of values) {
    const c = cleanValue(v ?? "");
    if (c && !seen.has(c.toLowerCase())) seen.set(c.toLowerCase(), c);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

export function ValueCombobox({
  id,
  value,
  options,
  onChange,
  noun,
  loading,
  maxLength,
  invalid,
}: {
  id: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  noun: string;
  loading?: boolean | undefined;
  maxLength: number;
  invalid?: boolean | undefined;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const typed = cleanValue(search);
  const existing = options.find((o) => valueKey(o) === typed.toLowerCase());
  const current = cleanValue(value);
  const isNew = Boolean(current) && !options.some((o) => valueKey(o) === current.toLowerCase());
  const canAdd = typed.length >= 2 && typed.length <= maxLength && !existing;

  const pick = (next: string) => {
    onChange(next);
    setSearch("");
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setSearch("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          className={cn("vc-trigger", invalid && "vc-trigger-invalid")}
        >
          <span className={cn("vc-value", !current && "vc-placeholder")}>
            {current || `Select ${noun}`}
          </span>
          {isNew && <span className="vc-new">New</span>}
          <ChevronsUpDown className="vc-icon" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent className="vc-content" align="start" side="bottom" avoidCollisions={false}>
        <Command
          filter={(itemValue, query) =>
            itemValue.toLowerCase().includes(cleanValue(query).toLowerCase()) ? 1 : 0
          }
        >
          <CommandInput
            placeholder={`Search or add a ${noun}…`}
            value={search}
            onValueChange={setSearch}
            maxLength={maxLength + 10}
          />
          <CommandList>
            {loading ? (
              <div className="vc-hint">Loading {noun}s…</div>
            ) : (
              <CommandEmpty>
                {typed.length > maxLength
                  ? `Use at most ${maxLength} characters.`
                  : typed.length === 1
                    ? "Type at least 2 characters to add."
                    : `No ${noun}s found.`}
              </CommandEmpty>
            )}
            {canAdd && (
              <CommandGroup>
                <CommandItem value={`__add__ ${typed}`} onSelect={() => pick(typed)}>
                  <Plus className="vc-item-icon" aria-hidden />
                  Add new {noun} “{typed}”
                </CommandItem>
              </CommandGroup>
            )}
            {options.length > 0 && (
              <CommandGroup heading={`Existing ${noun}s`}>
                {options.map((o) => (
                  <CommandItem key={o} value={o} onSelect={() => pick(o)}>
                    <Check
                      className={cn(
                        "vc-item-icon",
                        valueKey(o) === current.toLowerCase() ? "opacity-100" : "opacity-0",
                      )}
                      aria-hidden
                    />
                    {o}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
        <p className="vc-footnote">A new {noun} is saved only when you save this property.</p>
      </PopoverContent>
    </Popover>
  );
}
