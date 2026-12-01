export type PaymentMethodId = 'us_card' | 'ach_debit' | 'international_card' | 'international_fx' | 'manual_card';
export type FeeHandlingMode = 'pass_to_client' | 'absorb_fee';
export interface FeeSchedule {
    id: string;
    label: string;
    rate: number;
    fixedFee: number;
    feeCap?: number;
}
export declare const STRIPE_US_SCHEDULES: Record<PaymentMethodId, FeeSchedule>;
export declare const PROCESSOR_SCHEDULES: readonly FeeSchedule[];
export interface GrossUpResult {
    baseAmount: number;
    clientTotal: number;
    processingFee: number;
    passThroughFee: number;
    netPayout: number;
    effectiveRatePercent: number;
    stripeInvoicingStarterExtraFee: number;
}
export declare function roundCents(value: number): number;
export declare function computeScheduleFee(chargeAmount: number, schedule: Pick<FeeSchedule, 'rate' | 'fixedFee' | 'feeCap'>): number;
/**
 * Computes either absorbed net payout or exact reverse gross-up total `(target + fixed) / (1 - rate)`
 * while respecting flat fee caps such as Stripe ACH's $5.00 cap above $625.
 */
export declare function calculateGrossUp(params: {
    amount: number;
    method?: PaymentMethodId | FeeSchedule;
    mode?: FeeHandlingMode;
}): GrossUpResult;
export declare function compareProcessors(amount: number, mode?: FeeHandlingMode): Array<GrossUpResult & {
    schedule: FeeSchedule;
}>;
export declare function calculateProratedLateFee(params: {
    principalAmount: number;
    monthlyRatePercent: number;
    daysOverdue: number;
    flatAdminFee?: number;
}): {
    principalAmount: number;
    annualPercentageRate: number;
    accruedInterest: number;
    flatAdminFee: number;
    totalLateFee: number;
    updatedTotal: number;
};
