export type PaymentMethodId =
  | 'us_card'
  | 'ach_debit'
  | 'international_card'
  | 'international_fx'
  | 'manual_card'

export type FeeHandlingMode = 'pass_to_client' | 'absorb_fee'

export interface FeeSchedule {
  id: string
  label: string
  rate: number
  fixedFee: number
  feeCap?: number
}

export const STRIPE_US_SCHEDULES: Record<PaymentMethodId, FeeSchedule> = {
  us_card: {
    id: 'us_card',
    label: 'US Card / Apple Pay / Google Pay (2.9% + $0.30)',
    rate: 0.029,
    fixedFee: 0.3,
  },
  ach_debit: {
    id: 'ach_debit',
    label: 'US ACH Direct Debit (0.8%, $5.00 cap)',
    rate: 0.008,
    fixedFee: 0,
    feeCap: 5,
  },
  international_card: {
    id: 'international_card',
    label: 'International Card (4.4% + $0.30)',
    rate: 0.044,
    fixedFee: 0.3,
  },
  international_fx: {
    id: 'international_fx',
    label: 'International Card + FX Conversion (5.4% + $0.30)',
    rate: 0.054,
    fixedFee: 0.3,
  },
  manual_card: {
    id: 'manual_card',
    label: 'Manually Keyed Card (3.4% + $0.30)',
    rate: 0.034,
    fixedFee: 0.3,
  },
}

export const PROCESSOR_SCHEDULES: readonly FeeSchedule[] = [
  STRIPE_US_SCHEDULES.ach_debit,
  STRIPE_US_SCHEDULES.us_card,
  {
    id: 'stripe_invoicing_starter',
    label: 'Stripe Invoicing Starter (2.9% + $0.30 + 0.4% invoice fee)',
    rate: 0.033,
    fixedFee: 0.3,
  },
  {
    id: 'square_invoices_free',
    label: 'Square Invoices Free (3.3% + $0.30)',
    rate: 0.033,
    fixedFee: 0.3,
  },
  {
    id: 'paypal_checkout_us',
    label: 'PayPal Standard US Checkout (3.49% + $0.49)',
    rate: 0.0349,
    fixedFee: 0.49,
  },
] as const

export interface GrossUpResult {
  baseAmount: number
  clientTotal: number
  processingFee: number
  passThroughFee: number
  netPayout: number
  effectiveRatePercent: number
  stripeInvoicingStarterExtraFee: number
}

export function roundCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function computeScheduleFee(
  chargeAmount: number,
  schedule: Pick<FeeSchedule, 'rate' | 'fixedFee' | 'feeCap'>,
): number {
  if (!Number.isFinite(chargeAmount) || chargeAmount <= 0) return 0
  const raw = chargeAmount * schedule.rate + schedule.fixedFee
  const capped = schedule.feeCap != null ? Math.min(raw, schedule.feeCap) : raw
  return roundCents(capped)
}

/**
 * Computes either absorbed net payout or exact reverse gross-up total `(target + fixed) / (1 - rate)`
 * while respecting flat fee caps such as Stripe ACH's $5.00 cap above $625.
 */
export function calculateGrossUp(params: {
  amount: number
  method?: PaymentMethodId | FeeSchedule
  mode?: FeeHandlingMode
}): GrossUpResult {
  const cleanAmount =
    Number.isFinite(params.amount) && params.amount > 0 ? roundCents(params.amount) : 0
  if (cleanAmount <= 0) {
    return {
      baseAmount: 0,
      clientTotal: 0,
      processingFee: 0,
      passThroughFee: 0,
      netPayout: 0,
      effectiveRatePercent: 0,
      stripeInvoicingStarterExtraFee: 0,
    }
  }

  const schedule: FeeSchedule =
    typeof params.method === 'object' && params.method !== null
      ? params.method
      : STRIPE_US_SCHEDULES[params.method ?? 'us_card']
  const mode: FeeHandlingMode = params.mode ?? 'pass_to_client'

  let clientTotal = cleanAmount
  if (mode === 'pass_to_client') {
    const uncappedGross = (cleanAmount + schedule.fixedFee) / (1 - schedule.rate)
    if (
      schedule.feeCap != null &&
      uncappedGross * schedule.rate + schedule.fixedFee >= schedule.feeCap
    ) {
      clientTotal = roundCents(cleanAmount + schedule.feeCap)
    } else {
      clientTotal = roundCents(uncappedGross)
    }
  }

  const processingFee = computeScheduleFee(clientTotal, schedule)
  const passThroughFee =
    mode === 'pass_to_client' ? roundCents(Math.max(0, clientTotal - cleanAmount)) : 0
  const netPayout = roundCents(Math.max(0, clientTotal - processingFee))
  const effectiveRatePercent =
    clientTotal > 0
      ? Math.round(((processingFee / clientTotal) * 100 + Number.EPSILON) * 100) / 100
      : 0
  const stripeInvoicingStarterExtraFee = roundCents(clientTotal * 0.004)

  return {
    baseAmount: cleanAmount,
    clientTotal,
    processingFee,
    passThroughFee,
    netPayout,
    effectiveRatePercent,
    stripeInvoicingStarterExtraFee,
  }
}

export function compareProcessors(
  amount: number,
  mode: FeeHandlingMode = 'absorb_fee',
): Array<GrossUpResult & { schedule: FeeSchedule }> {
  return PROCESSOR_SCHEDULES.map((schedule) => ({
    schedule,
    ...calculateGrossUp({ amount, method: schedule, mode }),
  }))
}

export function calculateProratedLateFee(params: {
  principalAmount: number
  monthlyRatePercent: number
  daysOverdue: number
  flatAdminFee?: number
}): {
  principalAmount: number
  annualPercentageRate: number
  accruedInterest: number
  flatAdminFee: number
  totalLateFee: number
  updatedTotal: number
} {
  const principal =
    Number.isFinite(params.principalAmount) && params.principalAmount > 0
      ? roundCents(params.principalAmount)
      : 0
  const days =
    Number.isFinite(params.daysOverdue) && params.daysOverdue > 0
      ? Math.floor(params.daysOverdue)
      : 0
  const monthly =
    Number.isFinite(params.monthlyRatePercent) && params.monthlyRatePercent > 0
      ? params.monthlyRatePercent
      : 0
  const flat =
    Number.isFinite(params.flatAdminFee) && (params.flatAdminFee ?? 0) > 0
      ? roundCents(params.flatAdminFee!)
      : 0

  const annualPercentageRate = roundCents(monthly * 12)
  if (principal <= 0 || days <= 0) {
    return {
      principalAmount: principal,
      annualPercentageRate,
      accruedInterest: 0,
      flatAdminFee: 0,
      totalLateFee: 0,
      updatedTotal: principal,
    }
  }

  const accruedInterest = roundCents(principal * ((monthly * 12) / 100) * (days / 365))
  const totalLateFee = roundCents(accruedInterest + flat)
  return {
    principalAmount: principal,
    annualPercentageRate,
    accruedInterest,
    flatAdminFee: flat,
    totalLateFee,
    updatedTotal: roundCents(principal + totalLateFee),
  }
}
