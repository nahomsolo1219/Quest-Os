"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adjustCreditAction, cashPaymentAction, cookDaysAction, discountAction, lastDayAction, pauseAction, renewAction, repriceAction, staffPaymentAction, payFromCreditAction } from "@/app/staff/clients/actions";
import { S } from "@/app/staff/clients/strings";
import { useAction } from "./use-action";

/** Owner-only monthly discount with a reason (business rule 7). */
export function DiscountForm({ subscriptionId, current }: { subscriptionId: string; current: number }) {
  const { run, pending } = useAction();
  const [amount, setAmount] = useState(String(current));
  const [reason, setReason] = useState("");
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => discountAction({ subscriptionId, discountMonthBirr: Number(amount), reason })); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="discount-amount">{S.discount}</Label>
          <Input id="discount-amount" type="number" inputMode="numeric" min={0} step={1} className="h-11" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="discount-reason">{S.discountReason}</Label>
          <Input id="discount-reason" required className="h-11" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </div>
      <Button type="submit" variant="outline" className="h-11" disabled={pending}>{S.applyDiscount}</Button>
    </form>
  );
}

export function PauseForm({ clientId, weeks: weekOptions }: { clientId: string; weeks: { value: string; label: string }[] }) {
  const { run, pending } = useAction();
  const [startWeek, setStartWeek] = useState(weekOptions[0]?.value ?? "");
  const [weeks, setWeeks] = useState("1");
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => pauseAction({ clientId, startWeek, weeks: Number(weeks) })); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="pause-start">{S.pauseStart}</Label>
          <select id="pause-start" className="h-11 w-full rounded-md border bg-card px-3 text-sm" value={startWeek} onChange={(e) => setStartWeek(e.target.value)}>
            {weekOptions.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pause-weeks">{S.pauseWeeks}</Label>
          <Input id="pause-weeks" type="number" inputMode="numeric" min={1} max={12} className="h-11" value={weeks} onChange={(e) => setWeeks(e.target.value)} />
        </div>
      </div>
      <Button type="submit" variant="outline" className="h-11" disabled={pending}>{S.pause}</Button>
    </form>
  );
}

export function RenewButton({ clientId }: { clientId: string }) {
  const { run, pending } = useAction();
  return <Button variant="outline" className="h-11" disabled={pending} onClick={() => run(() => renewAction({ clientId }))}>{S.renew}</Button>;
}

export function LastDayForm({ clientId, endDate, minDate }: { clientId: string; endDate: string; minDate: string }) {
  const { run, pending } = useAction();
  const [lastDay, setLastDay] = useState(endDate);
  const [reason, setReason] = useState("");
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => lastDayAction({ clientId, lastDay, reason }), { onDone: () => setReason("") }); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="last-day">{S.lastDayLabel}</Label>
          <Input id="last-day" type="date" min={minDate} className="h-11" value={lastDay} onChange={(e) => setLastDay(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="last-day-reason">{S.lastDayReason}</Label>
          <Input id="last-day-reason" className="h-11" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={S.lastDayReasonHint} required />
        </div>
      </div>
      <Button type="submit" variant="outline" className="h-11" disabled={pending || !reason.trim()}>{S.lastDaySave}</Button>
    </form>
  );
}

export function RepriceForm({ subscriptionId, locked }: { subscriptionId: string; locked: boolean }) {
  const { run, pending } = useAction();
  const [reason, setReason] = useState("");
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => repriceAction({ subscriptionId, reason: reason || undefined })); }}>
      {locked ? (
        <div className="space-y-1.5">
          <Label htmlFor="reprice-reason">{S.repriceReason}</Label>
          <Input id="reprice-reason" required className="h-11" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      ) : null}
      <Button type="submit" variant="outline" className="h-11" disabled={pending}>{S.reprice}</Button>
    </form>
  );
}

/** Cash at the counter: submits and confirms in one step. */
/** Staff record a received payment: cash, or a CBE / Telebirr transfer with the receipt photo (D729). */
export function StaffPaymentForm({ invoiceId, amountLabel }: { invoiceId: string; amountLabel: string }) {
  const { run, pending } = useAction();
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setError(null);
    if (method !== "cash" && !file) { setError(S.payReceiptNeeded); return; }
    const fd = new FormData();
    fd.set("invoiceId", invoiceId); fd.set("method", method); fd.set("reference", reference);
    if (file && method !== "cash") {
      // compressed in the browser like the client's own upload (max 1600 px, about 0.5 MB)
      const { default: imageCompression } = await import("browser-image-compression");
      const small = await imageCompression(file, { maxWidthOrHeight: 1600, maxSizeMB: 0.5, useWebWorker: true }).catch(() => file);
      fd.set("receipt", new File([small], file.name.replace(/\.\w+$/, "") + ".jpg", { type: small.type || "image/jpeg" }));
    }
    run(() => staffPaymentAction(fd), { onDone: () => { setReference(""); setFile(null); } });
  };
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`pay-method-${invoiceId}`}>{S.payMethod}</Label>
          <select id={`pay-method-${invoiceId}`} className="h-11 w-full rounded-md border bg-card px-3 text-sm" value={method} onChange={(e) => setMethod(e.target.value)}>
            {["cash", "cbe", "telebirr"].map((m) => <option key={m} value={m}>{S.payMethods[m]}</option>)}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`pay-ref-${invoiceId}`}>{method === "cash" ? S.cashReference : S.payReference}</Label>
          <Input id={`pay-ref-${invoiceId}`} className="h-11" value={reference} onChange={(e) => setReference(e.target.value)} />
        </div>
      </div>
      {method !== "cash" ? (
        <div className="space-y-1.5">
          <Label htmlFor={`pay-receipt-${invoiceId}`}>{S.payReceipt}</Label>
          <Input id={`pay-receipt-${invoiceId}`} type="file" accept="image/*" className="h-11 py-2" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>
      ) : null}
      {error ? <p className="text-sm font-medium text-danger">{error}</p> : null}
      <Button type="submit" className="h-11" disabled={pending}>{S.recordPayment} · {amountLabel}</Button>
    </form>
  );
}

export function UseCreditButton({ invoiceId, label }: { invoiceId: string; label: string }) {
  const { run, pending } = useAction();
  return <Button type="button" variant="outline" className="h-11" disabled={pending} onClick={() => run(() => payFromCreditAction({ invoiceId }))}>{label}</Button>;
}

export function AdjustCreditForm({ clientId }: { clientId: string }) {
  const { run, pending } = useAction();
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const n = Number(amount);
  const ok = amount.trim() !== "" && Number.isInteger(n) && n !== 0 && reason.trim().length >= 3;
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => adjustCreditAction({ clientId, amountBirr: n, reason }), { onDone: () => { setAmount(""); setReason(""); } }); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="credit-amount">{S.creditAmount}</Label>
          <Input id="credit-amount" className="h-11" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="credit-reason">{S.creditReason}</Label>
          <Input id="credit-reason" className="h-11" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </div>
      <Button type="submit" variant="outline" className="h-11" disabled={pending || !ok}>{S.creditSave}</Button>
    </form>
  );
}

export function CookDaysForm({ clientId, days }: { clientId: string; days: { date: string; label: string; onSheet: boolean }[] }) {
  const { run, pending } = useAction();
  const [picked, setPicked] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const toggle = (d: string) => setPicked((p) => (p.includes(d) ? p.filter((x) => x !== d) : [...p, d]));
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => cookDaysAction({ clientId, dates: picked, reason }), { onDone: () => { setPicked([]); setReason(""); } }); }}>
      <div className="flex flex-wrap gap-2">
        {days.map((d) => (
          <label key={d.date} className={`flex h-11 items-center gap-2 rounded-md border px-3 text-sm ${d.onSheet ? "opacity-50" : "bg-card"}`}>
            <input type="checkbox" disabled={d.onSheet} checked={picked.includes(d.date)} onChange={() => toggle(d.date)} />
            {d.label}{d.onSheet ? " ✓" : ""}
          </label>
        ))}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="cook-reason">{S.creditReason}</Label>
        <Input id="cook-reason" className="h-11" value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
      <Button type="submit" variant="outline" className="h-11" disabled={pending || picked.length === 0 || reason.trim().length < 3}>{S.cookDaysSave}</Button>
    </form>
  );
}

export function CashPaymentForm({ invoiceId, amountLabel }: { invoiceId: string; amountLabel: string }) {
  const { run, pending } = useAction();
  const [reference, setReference] = useState("");
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => cashPaymentAction({ invoiceId, reference: reference || undefined })); }}>
      <div className="min-w-40 flex-1 space-y-1.5">
        <Label htmlFor={`cash-ref-${invoiceId}`}>{S.cashReference}</Label>
        <Input id={`cash-ref-${invoiceId}`} className="h-11" value={reference} onChange={(e) => setReference(e.target.value)} />
      </div>
      <Button type="submit" className="h-11" disabled={pending}>{S.recordCash} · {amountLabel}</Button>
    </form>
  );
}
