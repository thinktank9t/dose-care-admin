"use client";

import { useEffect, useId, useState } from "react";

import { searchCouponUsers, type CouponUserHit } from "@/app/admin/coupons/actions";

function labelFor(person: CouponUserHit): string {
  if (person.name) return person.name;
  if (person.email) return person.email;
  return person.is_anonymous ? "Anonymous account" : "Unnamed user";
}

function detailFor(person: CouponUserHit): string {
  if (person.email) return person.email;
  return person.is_anonymous ? "Anonymous account" : "No email";
}

export function CouponPeople() {
  const listId = useId();
  const [audience, setAudience] = useState<"everyone" | "selected">("everyone");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<CouponUserHit[]>([]);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<CouponUserHit[]>([]);

  useEffect(() => {
    if (audience !== "selected") return;
    const needle = query.trim();
    if (needle.length < 2) {
      setHits([]);
      setOpen(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void searchCouponUsers(needle).then((rows) => {
        if (cancelled) return;
        setHits(rows);
        setOpen(true);
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [audience, query]);

  function pick(person: CouponUserHit) {
    setPicked((current) =>
      current.some((row) => row.id === person.id) ? current : [...current, person],
    );
    setQuery("");
    setHits([]);
    setOpen(false);
  }

  const suggestions = hits.filter((hit) => !picked.some((row) => row.id === hit.id));

  return (
    <div className="contents">
      <div>
        <label htmlFor="coupon-audience" className="label-micro block">
          Who
        </label>
        <select
          id="coupon-audience"
          name="audience"
          className="field mt-2"
          value={audience}
          onChange={(event) => {
            const next = event.target.value === "selected" ? "selected" : "everyone";
            setAudience(next);
            if (next === "everyone") {
              setQuery("");
              setHits([]);
              setOpen(false);
              setPicked([]);
            }
          }}
        >
          <option value="everyone">Everyone</option>
          <option value="selected">Selected people</option>
        </select>
      </div>

      {audience === "selected" ? (
        <div className="sm:col-span-2">
          <label htmlFor="coupon-user-search" className="label-micro block">
            People
          </label>
          <p className="mt-2 text-small text-ink-2">
            Search by name or email, then choose each person this coupon is for.
          </p>
          <input type="hidden" name="user_ids" value={picked.map((person) => person.id).join(",")} />
          {picked.length > 0 ? (
            <ul className="mt-3 flex flex-wrap gap-2">
              {picked.map((person) => (
                <li key={person.id}>
                  <span className="inline-flex items-center gap-2 rounded-full border border-line bg-accent-soft px-3 py-1 text-[13px] font-semibold text-accent-ink">
                    <span>
                      {labelFor(person)}
                      <span className="mt-0.5 block text-[11px] font-normal normal-case tracking-normal text-ink-2">
                        {detailFor(person)}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="text-[16px] leading-none"
                      aria-label={`Remove ${labelFor(person)}`}
                      onClick={() =>
                        setPicked((current) => current.filter((row) => row.id !== person.id))
                      }
                    >
                      ×
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="relative mt-3">
            <input
              id="coupon-user-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onFocus={() => {
                if (suggestions.length > 0) setOpen(true);
              }}
              className="field"
              placeholder="Search name or email"
              autoComplete="off"
              role="combobox"
              aria-expanded={open && suggestions.length > 0}
              aria-controls={listId}
              aria-autocomplete="list"
            />
            {open && query.trim().length >= 2 ? (
              <ul
                id={listId}
                role="listbox"
                className="absolute z-10 mt-1 max-h-64 w-full overflow-auto rounded-[14px] border border-line bg-surface"
              >
                {suggestions.length === 0 ? (
                  <li className="px-4 py-3 text-small text-ink-2">No matching people.</li>
                ) : (
                  suggestions.map((person) => (
                    <li key={person.id} role="option" aria-selected={false}>
                      <button
                        type="button"
                        className="block w-full px-4 py-3 text-left hover:bg-bg"
                        onClick={() => pick(person)}
                      >
                        <span className="block text-ink">{labelFor(person)}</span>
                        <span className="block text-small text-ink-2">{detailFor(person)}</span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
